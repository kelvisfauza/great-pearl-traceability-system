import { LinearGradient } from "expo-linear-gradient";
import { SymbolView } from "expo-symbols";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Modal, Pressable, StyleSheet, Vibration, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { alerts } from "@/lib/alerts";
import { answerCall, finishCall, getCallState, getIncomingCall, placeCall } from "@/lib/api.gen";
import { CallLink } from "@/lib/call-link";
import { callClock } from "@/lib/call-signal";
import type { StreamLike } from "@/lib/call-types";
import { failureWords } from "@/lib/failure";
import { impact } from "@/lib/haptics";
import type { Planned } from "@/lib/os/notifications";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";
import { rtc } from "@/lib/webrtc";

// How often the open app looks for a call ringing for this person, and checks on the one in progress.
const LOOK_EVERY = 4000;
const WATCH_EVERY = 2500;
// How long an unanswered call rings before it counts as missed, as on the website.
const RING_FOR = 20_000;
export const CALLS_UNAVAILABLE = "Voice calls need the newest version of the app. Update the app to make and answer calls.";

interface Incoming {
  id: string;
  callerId: string;
  name: string;
  video: boolean;
}

interface Active {
  /** Empty while the call is still being started. */
  id: string;
  name: string;
  outgoing: boolean;
  phase: "calling" | "connecting" | "talking";
  since: number | null;
}

interface CallContextValue {
  /** Rings a colleague. Says why on screen when the call cannot start. */
  startCall: (person: { userId: string; name: string }) => void;
  /** False on an installed app from before calls were added. */
  available: boolean;
  inCall: boolean;
}

const CallContext = createContext<CallContextValue>({ startCall: () => undefined, available: false, inCall: false });
export const useCalls = () => useContext(CallContext);

const stopStream = (stream: StreamLike | null) => {
  for (const track of stream?.getTracks() ?? []) track.stop();
};

/**
 * Voice calls between staff, on every screen: rings and shows a colleague's call while the app is open, and
 * places calls. The call record is the website's, so a phone and a browser can call each other.
 */
export function CallProvider({ children }: { children: ReactNode }) {
  const { phase } = useStaffSession();
  const toast = useToast();
  const ready = phase.kind === "ready";
  const email = phase.kind === "ready" ? phase.staff.email : null;
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [active, setActive] = useState<Active | null>(null);
  const [muted, setMuted] = useState(false);
  const [planned, setPlanned] = useState<Planned<"call">[]>([]);
  const incomingRef = useRef(incoming);
  incomingRef.current = incoming;
  const activeRef = useRef(active);
  activeRef.current = active;
  const link = useRef<CallLink | null>(null);
  const ringTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Each call gets a number, so an answer that arrives after the person hung up is ignored.
  const turn = useRef(0);
  const handled = useRef(new Set<string>());

  alerts.useSchedule(planned, { scope: "calls" });

  const say = useCallback((message: string) => toast.show({ message, symbol: "phone" }), [toast]);

  const stopRinging = useCallback(() => {
    Vibration.cancel();
    setPlanned([]);
  }, []);

  /** Puts the phone back to no call. The saved record is closed separately by whoever calls this. */
  const clear = useCallback(() => {
    turn.current += 1;
    if (ringTimer.current) clearTimeout(ringTimer.current);
    ringTimer.current = null;
    link.current = null;
    setActive(null);
    setMuted(false);
  }, []);

  const close = useCallback((id: string, outcome: "declined" | "ended" | "missed") => {
    if (id) void finishCall({ id, outcome }).catch(() => undefined);
  }, []);

  /** The call is over on the other side or failed: let go of it here and close the record. */
  const over = useCallback(
    (message: string, tell: boolean) => {
      const current = activeRef.current;
      if (!current) return;
      link.current?.close(tell);
      close(current.id, "ended");
      clear();
      say(message);
    },
    [clear, close, say],
  );

  const connect = useCallback(
    async (call: { id: string; me: string; peer: string; name: string; caller: boolean; iceServers: { urls: string[]; username?: string; credential?: string }[] }, stream: StreamLike) => {
      if (!rtc) return;
      const made = new CallLink({
        rtc,
        callId: call.id,
        me: call.me,
        peer: call.peer,
        caller: call.caller,
        iceServers: call.iceServers,
        onConnected: () => {
          if (ringTimer.current) clearTimeout(ringTimer.current);
          ringTimer.current = null;
          setActive((now) => (now ? { ...now, phase: "talking", since: Date.now() } : now));
        },
        onHangup: () => over("Call ended", false),
        onBusy: () => over(`${call.name} is on another call.`, false),
        onFailed: () => over("The call could not connect. Check your network and try again.", true),
      });
      link.current = made;
      await made.open(stream);
    },
    [over],
  );

  const startCall = useCallback(
    (person: { userId: string; name: string }) => {
      if (!rtc) return say(CALLS_UNAVAILABLE);
      if (activeRef.current || incomingRef.current) return say("You are already in a call.");
      const mine = ++turn.current;
      setActive({ id: "", name: person.name, outgoing: true, phase: "calling", since: null });
      void (async () => {
        // The microphone comes first, so a colleague's phone never rings for a call that cannot be heard.
        const stream = await rtc.microphone().catch(() => null);
        if (!stream) {
          if (mine === turn.current) clear();
          return say("Allow the microphone for this app to make a call.");
        }
        let placed: Awaited<ReturnType<typeof placeCall>>;
        try {
          placed = await placeCall({ userId: person.userId });
        } catch (error) {
          stopStream(stream);
          if (mine === turn.current) clear();
          return say(failureWords(error, "start the call", "Calls"));
        }
        if (!placed.ok || !placed.callId) {
          stopStream(stream);
          if (mine === turn.current) clear();
          return say(placed.message);
        }
        const id = placed.callId;
        if (mine !== turn.current) {
          // Hung up while the call was being started.
          stopStream(stream);
          return close(id, "ended");
        }
        setActive((now) => (now ? { ...now, id } : now));
        await connect({ id, me: placed.me, peer: person.userId, name: person.name, caller: true, iceServers: placed.iceServers }, stream);
        ringTimer.current = setTimeout(() => {
          const current = activeRef.current;
          if (!current || current.id !== id || current.phase === "talking") return;
          link.current?.close(true);
          close(id, "missed");
          clear();
          say(`${person.name} is currently unavailable, please try again later.`);
        }, RING_FOR);
      })();
    },
    [clear, close, connect, say],
  );

  const accept = useCallback(() => {
    const call = incomingRef.current;
    if (!call || !rtc) return;
    stopRinging();
    setIncoming(null);
    const mine = ++turn.current;
    setActive({ id: call.id, name: call.name, outgoing: false, phase: "connecting", since: null });
    void (async () => {
      const stream = await rtc.microphone().catch(() => null);
      if (!stream) {
        close(call.id, "declined");
        if (mine === turn.current) clear();
        return say("Allow the microphone for this app to answer calls.");
      }
      try {
        const answered = await answerCall({ id: call.id });
        if (!answered.ok) throw new Error(answered.message);
        if (mine !== turn.current) {
          stopStream(stream);
          return close(call.id, "ended");
        }
        await connect({ id: call.id, me: answered.me, peer: call.callerId, name: call.name, caller: false, iceServers: answered.iceServers }, stream);
      } catch (error) {
        stopStream(stream);
        if (mine === turn.current) clear();
        say(error instanceof Error && error.message === "This call has already ended." ? error.message : "We could not answer the call. Check your connection.");
      }
    })();
  }, [clear, close, connect, say, stopRinging]);

  const decline = useCallback(() => {
    const call = incomingRef.current;
    if (!call) return;
    stopRinging();
    setIncoming(null);
    close(call.id, "declined");
  }, [close, stopRinging]);

  const hangUp = useCallback(() => {
    const current = activeRef.current;
    if (!current) return;
    link.current?.close(true);
    close(current.id, "ended");
    clear();
  }, [clear, close]);

  const toggleMute = useCallback(() => {
    setMuted((was) => {
      link.current?.setMuted(!was);
      return !was;
    });
  }, []);

  // Looks for a call ringing for this person while the app is open.
  useEffect(() => {
    handled.current = new Set();
    if (!ready) return;
    let stopped = false;
    const look = async () => {
      if (stopped || AppState.currentState !== "active" || incomingRef.current || activeRef.current) return;
      try {
        const { call } = await getIncomingCall();
        if (stopped || !call || handled.current.has(call.id) || incomingRef.current || activeRef.current) return;
        handled.current.add(call.id);
        setIncoming(call);
        impact();
        Vibration.vibrate([0, 700, 1300], true);
        setPlanned([{ id: call.id, kind: "call", title: `${call.name} is calling`, body: "Open to answer.", at: new Date(Date.now() + 1000) }]);
      } catch {
        // Looked for again at the next turn.
      }
    };
    void look();
    const timer = setInterval(() => void look(), LOOK_EVERY);
    const subscription = AppState.addEventListener("change", (state) => state === "active" && void look());
    return () => {
      stopped = true;
      clearInterval(timer);
      subscription.remove();
    };
  }, [ready, email]);

  // Stops ringing when the caller gives up before this person answers.
  const incomingId = incoming?.id ?? null;
  useEffect(() => {
    if (!incomingId) return;
    const timer = setInterval(async () => {
      try {
        const state = await getCallState({ id: incomingId });
        if (state.status === "ringing" || incomingRef.current?.id !== incomingId) return;
        const name = incomingRef.current.name;
        stopRinging();
        setIncoming(null);
        say(`Missed call from ${name}`);
      } catch {
        // Checked again at the next turn.
      }
    }, WATCH_EVERY);
    return () => clearInterval(timer);
  }, [incomingId, say, stopRinging]);

  // Follows the saved record of the call in progress, in case the other side's goodbye never arrives.
  const activeId = active?.id || null;
  useEffect(() => {
    if (!activeId) return;
    const timer = setInterval(async () => {
      try {
        const state = await getCallState({ id: activeId });
        const current = activeRef.current;
        if (!current || current.id !== activeId) return;
        if (state.status === "active" && current.phase === "calling") setActive({ ...current, phase: "connecting" });
        if (state.over) over(state.status === "declined" ? `${current.name} declined the call` : "Call ended", false);
      } catch {
        // Checked again at the next turn.
      }
    }, WATCH_EVERY);
    return () => clearInterval(timer);
  }, [activeId, over]);

  // Signing out, or the screen going away, never leaves a call or a ring behind.
  useEffect(() => {
    if (ready) return;
    const current = activeRef.current;
    if (current) {
      link.current?.close(true);
      close(current.id, "ended");
      clear();
    }
    stopRinging();
    setIncoming(null);
  }, [ready, clear, close, stopRinging]);
  useEffect(() => () => Vibration.cancel(), []);

  const value = useMemo(() => ({ startCall, available: !!rtc, inCall: !!active || !!incoming }), [startCall, active, incoming]);

  return (
    <CallContext.Provider value={value}>
      {children}
      <Modal visible={!!incoming || !!active} animationType="slide" statusBarTranslucent onRequestClose={() => undefined}>
        {incoming ? (
          <CallScreen
            name={incoming.name}
            line={incoming.video ? "Incoming video call (answered with voice only)" : "Incoming voice call"}
            note={rtc ? null : CALLS_UNAVAILABLE}
          >
            <RoundButton label="Decline" symbol="decline" tone="end" onPress={decline} />
            {rtc ? <RoundButton label="Answer" symbol="answer" tone="go" onPress={accept} /> : null}
          </CallScreen>
        ) : active ? (
          <CallScreen name={active.name} line={active.phase === "calling" ? "Calling" : active.phase === "connecting" ? "Connecting" : null} since={active.since} note={null}>
            <RoundButton label={muted ? "Unmute" : "Mute"} symbol={muted ? "muted" : "mute"} tone="plain" onPress={toggleMute} />
            <RoundButton label="End call" symbol="decline" tone="end" onPress={hangUp} />
          </CallScreen>
        ) : null}
      </Modal>
    </CallContext.Provider>
  );
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

function CallScreen({ name, line, since = null, note, children }: { name: string; line: string | null; since?: number | null; note: string | null; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!since) return;
    const timer = setInterval(() => setTick((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [since]);
  const status = line ?? (since ? callClock((Date.now() - since) / 1000) : "");
  return (
    <View className="flex-1 bg-brand-emerald" style={{ paddingTop: insets.top + space.pause, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }}>
      <LinearGradient colors={[brand.emerald, brand.deep]} style={StyleSheet.absoluteFill} />
      <View className="flex-1 items-center">
        <View className="h-[112px] w-[112px] items-center justify-center rounded-full bg-brand-cream/15">
          <Text className="font-display text-brand-cream" style={{ fontSize: 44, lineHeight: 52 }}>
            {initials(name)}
          </Text>
        </View>
        <Text accessibilityRole="header" className="mt-group text-center font-display text-brand-cream" style={{ fontSize: 30, lineHeight: 38 }}>
          {name}
        </Text>
        <Text accessibilityLiveRegion="polite" className="mt-stack text-center text-lg text-brand-cream/80">
          {status}
        </Text>
        {note ? <Text className="mt-group text-center text-brand-cream/80">{note}</Text> : null}
      </View>
      <View className="flex-row items-start justify-evenly">{children}</View>
    </View>
  );
}

const SYMBOLS = {
  answer: symbolProps("phone.fill"),
  decline: symbolProps("phone.down.fill", { android: "call_end" }),
  mute: symbolProps("mic"),
  muted: symbolProps("mic.slash"),
} as const;

function RoundButton({ label, symbol, tone, onPress }: { label: string; symbol: keyof typeof SYMBOLS; tone: "go" | "end" | "plain"; onPress: () => void }) {
  const colors = useThemeColors();
  const fill = tone === "go" ? brand.leaf : tone === "end" ? colors.destructive : undefined;
  return (
    <View className="items-center">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        className="h-[72px] w-[72px] items-center justify-center rounded-full bg-brand-cream/15 active:opacity-70"
        style={fill ? { backgroundColor: fill } : undefined}
      >
        <SymbolView {...SYMBOLS[symbol]} size={30} tintColor={tone === "end" ? colors.destructiveForeground : brand.cream} />
      </Pressable>
      <Text className="mt-stack text-brand-cream">{label}</Text>
    </View>
  );
}
