import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Modal, Vibration, View } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";

import { useToast } from "@/components/ui/Toast";
import { alerts } from "@/lib/alerts";
import { answerCall, finishCall, getCallState, getGroupCallState, getIncomingCall, joinGroupCall, leaveGroupCall, placeCall, startGroupCall as startGroupCallOnServer } from "@/lib/api.gen";
import { CallLink } from "@/lib/call-link";
import { dropCallServers, heldCallServers, warmCallServers } from "@/lib/call-servers";
import { callScreenAnswered, callScreenBusy, callScreenEnd, callScreenSound, hasCallScreen, watchCallScreen } from "@/lib/callkit";
import { type CallScreenAction, OWN_RING_AFTER_MS, whoRings } from "@/lib/callkit-rules";
import { callLine, type CallPhase, CLOSE_AGAIN_MS, CLOSE_TRIES, closeAgain, CONNECT_FOR_MS, noAnswerLine, RING_FOR_MS, ringsBack, ringTimeUp, rungOut, SERVERS_RENEW_MS } from "@/lib/call-signal";
import type { IceServer, StreamLike } from "@/lib/call-types";
import { useDoorbell } from "@/lib/doorbell";
import { failureWords } from "@/lib/failure";
import { GroupLink } from "@/lib/group-link";
import { impact } from "@/lib/haptics";
import { showOverLock } from "@/lib/lock-call";
import type { NotificationEvent, Planned } from "@/lib/os/notifications";
import { ringsOnCallScreen } from "@/lib/push";
import { useStaffSession } from "@/lib/staff-session";
import { rtc } from "@/lib/webrtc";

import { CallBar, CallScreen, GroupCallScreen, type GroupPerson, RoundButton } from "./CallScreens";

// How often the open app looks for a call ringing for this person, and checks on the one in progress.
const LOOK_EVERY = 4000;
const WATCH_EVERY = 2500;
const GROUP_WATCH_EVERY = 4000;
// A group call rings longer, since several people have to reach their phones.
const GROUP_RING_FOR = 45_000;
export const CALLS_UNAVAILABLE = "Calls need the newest version of the app. Update the app to make and answer calls.";

type Incoming = { group: false; id: string; from: string; name: string; video: boolean } | { group: true; id: string; from: string; name: string; title: string | null; video: boolean };

interface Active {
  /** Empty while the call is still being started. */
  id: string;
  name: string;
  outgoing: boolean;
  video: boolean;
  phase: CallPhase;
  since: number | null;
}

interface Group {
  /** Empty while the call is still being started. */
  id: string;
  title: string;
  video: boolean;
  since: number | null;
  people: GroupPerson[];
}

interface CallContextValue {
  /** Rings a colleague. Says why on screen when the call cannot start. */
  startCall: (person: { userId: string; name: string; video?: boolean }) => void;
  /** Rings several colleagues into one call. */
  startGroupCall: (call: { people: { userId: string; name: string }[]; video: boolean; conversationId?: string }) => void;
  /** False on an installed app from before calls were added. */
  available: boolean;
  inCall: boolean;
}

const CallContext = createContext<CallContextValue>({ startCall: () => undefined, startGroupCall: () => undefined, available: false, inCall: false });
export const useCalls = () => useContext(CallContext);

const stopStream = (stream: StreamLike | null) => {
  for (const track of stream?.getTracks() ?? []) track.stop();
};

/** The microphone, with the camera for a video call; a refused camera still gives a voice call. */
async function openMedia(video: boolean): Promise<{ stream: StreamLike; video: boolean } | null> {
  if (!rtc) return null;
  if (video) {
    const both = await rtc.media(true).catch(() => null);
    if (both) return { stream: both, video: true };
  }
  const voice = await rtc.media(false).catch(() => null);
  return voice ? { stream: voice, video: false } : null;
}

/**
 * Voice, video and group calls between staff, on every screen: rings and shows a colleague's call while the
 * app is open, and places calls. The call records are the website's, so phones and browsers share calls.
 */
export function CallProvider({ children }: { children: ReactNode }) {
  const { phase } = useStaffSession();
  const toast = useToast();
  const ready = phase.kind === "ready" && !phase.staff.viewOnly;
  const email = phase.kind === "ready" ? phase.staff.email : null;
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [active, setActive] = useState<Active | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [camera, setCamera] = useState(true);
  // A call in progress shrunk to the bar at the top, so the rest of the app can be used. The call itself carries on.
  const [minimised, setMinimised] = useState(false);
  const insets = useSafeAreaInsets();
  const [local, setLocal] = useState<StreamLike | null>(null);
  const [remote, setRemote] = useState<StreamLike | null>(null);
  const [planned, setPlanned] = useState<Planned<"call">[]>([]);
  const incomingRef = useRef(incoming);
  incomingRef.current = incoming;
  const activeRef = useRef(active);
  activeRef.current = active;
  const groupRef = useRef(group);
  groupRef.current = group;
  const link = useRef<CallLink | null>(null);
  const groupLink = useRef<GroupLink | null>(null);
  const ringTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Each call gets a number, so an answer that arrives after the person hung up is ignored.
  const turn = useRef(0);
  const handled = useRef(new Set<string>());
  const busy = () => !!activeRef.current || !!groupRef.current || !!incomingRef.current;
  // Calls the iPhone's own call screen is showing (lib/callkit.ts): it rings for them, so the app stays quiet,
  // and it is told when such a call is over.
  const onPhoneScreen = useRef(new Set<string>());
  const ownRing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropFromPhoneScreen = useCallback((id: string, reason: "remote" | "unanswered" | "failed") => {
    onPhoneScreen.current.delete(id);
    callScreenEnd(id, reason);
  }, []);

  alerts.useSchedule(planned, { scope: "calls" });

  // On a locked Android phone the call screen shows over the lock only while a call rings or is in progress;
  // the moment there is none, the lock is back. Null means the phone may have opened it itself for a call.
  const overLock = useRef<boolean | null>(null);
  const lockScreen = useCallback((on: boolean) => {
    if (overLock.current === on) return;
    overLock.current = on;
    showOverLock(on);
  }, []);

  const say = useCallback((message: string) => toast.show({ message, symbol: "phone" }), [toast]);

  // What each watcher below does at its next look; the doorbell runs them at once when something changes.
  const lookNow = useRef<(fromPhoneScreen?: string) => void>(() => undefined);
  const checkIncoming = useRef<() => void>(() => undefined);
  const checkActive = useRef<() => void>(() => undefined);
  const checkGroup = useRef<() => void>(() => undefined);
  useDoorbell("call_sessions_changed", () => {
    lookNow.current();
    checkIncoming.current();
    checkActive.current();
  });
  useDoorbell("group_call_participants_changed", () => {
    lookNow.current();
    checkIncoming.current();
    checkGroup.current();
  });

  const stopRinging = useCallback(() => {
    if (ownRing.current) clearTimeout(ownRing.current);
    ownRing.current = null;
    rtc?.ringtone(false);
    Vibration.cancel();
    setPlanned([]);
  }, []);

  /** The call's sound and picture are ready: a video or group call starts on the loudspeaker, a voice call at the ear. */
  const began = useCallback((stream: StreamLike, loud: boolean) => {
    setLocal(stream);
    setCamera(true);
    setSpeaker(loud);
    rtc?.session(true, loud);
  }, []);

  /** Puts the phone back to no call. The saved record is closed separately by whoever calls this. */
  const clear = useCallback(() => {
    turn.current += 1;
    if (ringTimer.current) clearTimeout(ringTimer.current);
    ringTimer.current = null;
    link.current = null;
    groupLink.current = null;
    rtc?.ringback(false);
    rtc?.session(false, false);
    setActive(null);
    setGroup(null);
    setMinimised(false);
    setMuted(false);
    setSpeaker(false);
    setLocal(null);
    setRemote(null);
  }, []);

  const close = useCallback((id: string, outcome: "declined" | "ended" | "missed") => {
    if (!id) return;
    // The other phone rings until this is saved, so a try that did not get through is made again.
    const send = (triesLeft: number) => {
      finishCall({ id, outcome }).catch((failure: unknown) => {
        if (closeAgain(failure, triesLeft)) setTimeout(() => send(triesLeft - 1), CLOSE_AGAIN_MS);
      });
    };
    send(CLOSE_TRIES);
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
    async (call: { id: string; me: string; peer: string; name: string; caller: boolean; iceServers: IceServer[] }, stream: StreamLike) => {
      if (!rtc) return;
      const made = new CallLink({
        rtc,
        callId: call.id,
        me: call.me,
        peer: call.peer,
        caller: call.caller,
        iceServers: call.iceServers,
        onConnected: (arrived) => {
          if (ringTimer.current) clearTimeout(ringTimer.current);
          ringTimer.current = null;
          if (arrived) setRemote(arrived);
          setActive((now) => (now ? { ...now, phase: "talking", since: now.since ?? Date.now() } : now));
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
    (person: { userId: string; name: string; video?: boolean }) => {
      if (!rtc) return say(CALLS_UNAVAILABLE);
      if (busy()) return say("You are already in a call.");
      const wantsVideo = person.video === true;
      const mine = ++turn.current;
      setActive({ id: "", name: person.name, outgoing: true, video: wantsVideo, phase: "calling", since: null });
      void (async () => {
        // The microphone comes first, so a colleague's phone never rings for a call that cannot be heard.
        const media = await openMedia(wantsVideo);
        if (!media) {
          if (mine === turn.current) clear();
          return say("Allow the microphone for this app to make a call.");
        }
        const { stream, video } = media;
        // Hung up while the phone was asking for the microphone: nobody is rung.
        if (mine !== turn.current) return stopStream(stream);
        if (wantsVideo && !video) say("The camera is not allowed for this app, so this is a voice call.");
        // The caller hears the ringing tone from here until the call is answered or given up.
        began(stream, video);
        rtc?.ringback(true);
        // The connection details are already on the phone where it could fetch them ahead, so the call is sent at once.
        const held = heldCallServers();
        let placed: Awaited<ReturnType<typeof placeCall>>;
        try {
          placed = await placeCall({ userId: person.userId, video, ...(held ? { ownServers: true } : {}) });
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
        // The call is saved and the colleague's phone has been told: it is ringing there now.
        setActive((now) => (now ? { ...now, id, video, phase: "ringing" } : now));
        ringTimer.current = setTimeout(() => {
          const unanswered = () => {
            const current = activeRef.current;
            return !!current && current.id === id && current.phase !== "talking" && current.phase !== "connecting";
          };
          if (!unanswered()) return;
          void (async () => {
            // A colleague who answered in the last moment is connected, not cut off: the saved call is asked once.
            const state = await getCallState({ id }).catch(() => null);
            if (!unanswered()) return;
            if (ringTimeUp(state?.status ?? null) === "connect") return setActive((now) => (now && now.id === id ? { ...now, phase: "connecting" } : now));
            link.current?.close(true);
            close(id, "missed");
            clear();
            say(noAnswerLine(person.name, placed.reach));
          })();
        }, RING_FOR_MS);
        await connect({ id, me: placed.me, peer: person.userId, name: person.name, caller: true, iceServers: held ?? placed.iceServers }, stream);
      })();
    },
    [began, clear, close, connect, say],
  );

  // ---- Group calls ----

  const leaveGroup = useCallback(
    (message: string | null) => {
      const current = groupRef.current;
      if (!current) return;
      groupLink.current?.close(true);
      if (current.id) {
        // The others ring until this is saved, so a try that did not get through is made again.
        const id = current.id;
        const send = (triesLeft: number) => {
          leaveGroupCall({ id, outcome: "left" }).catch((failure: unknown) => {
            if (closeAgain(failure, triesLeft)) setTimeout(() => send(triesLeft - 1), CLOSE_AGAIN_MS);
          });
        };
        send(CLOSE_TRIES);
      }
      clear();
      if (message) say(message);
    },
    [clear, say],
  );

  const openGroup = useCallback(
    (call: { id: string; me: string; myName: string; iceServers: IceServer[] }, stream: StreamLike) => {
      if (!rtc) return;
      const change = (userId: string, next: Partial<GroupPerson>) =>
        setGroup((now) => {
          if (!now) return now;
          const known = now.people.some((person) => person.userId === userId);
          const people = known ? now.people.map((person) => (person.userId === userId ? { ...person, ...next } : person)) : [...now.people, { userId, name: "Colleague", joined: false, muted: false, stream: null, ...next }];
          return { ...now, people, since: now.since ?? (next.joined ? Date.now() : null) };
        });
      const made = new GroupLink({
        rtc,
        callId: call.id,
        me: call.me,
        myName: call.myName,
        iceServers: call.iceServers,
        onPeer: (peerId, next) => {
          if (next.joined && ringTimer.current) {
            clearTimeout(ringTimer.current);
            ringTimer.current = null;
          }
          change(peerId, next);
        },
        onPeerLeft: (peerId) => change(peerId, { joined: false, stream: null }),
        onKicked: () => leaveGroup("The host removed you from the call."),
        onForceMute: () => {
          setMuted(true);
          made.setMuted(true);
          say("The host muted your microphone.");
        },
      });
      groupLink.current = made;
      made.open(stream, []);
    },
    [leaveGroup, say],
  );

  const startGroupCall = useCallback(
    (call: { people: { userId: string; name: string }[]; video: boolean; conversationId?: string }) => {
      if (!rtc) return say(CALLS_UNAVAILABLE);
      if (busy()) return say("You are already in a call.");
      const mine = ++turn.current;
      const people = call.people.map((person) => ({ ...person, joined: false, muted: false, stream: null }));
      setGroup({ id: "", title: "Group call", video: call.video, since: null, people });
      void (async () => {
        const media = await openMedia(call.video);
        if (!media) {
          if (mine === turn.current) clear();
          return say("Allow the microphone for this app to make a call.");
        }
        const { stream, video } = media;
        let placed: Awaited<ReturnType<typeof startGroupCallOnServer>>;
        try {
          placed = await startGroupCallOnServer({ userIds: call.people.map((person) => person.userId), video, ...(call.conversationId ? { conversationId: call.conversationId } : {}) });
        } catch (error) {
          stopStream(stream);
          if (mine === turn.current) clear();
          return say(failureWords(error, "start the group call", "Calls"));
        }
        if (!placed.ok || !placed.callId) {
          stopStream(stream);
          if (mine === turn.current) clear();
          return say(placed.message);
        }
        const id = placed.callId;
        if (mine !== turn.current) {
          stopStream(stream);
          return void leaveGroupCall({ id, outcome: "left" }).catch(() => undefined);
        }
        began(stream, true);
        setGroup((now) => (now ? { ...now, id, title: placed.title, video } : now));
        openGroup({ id, me: placed.me, myName: placed.myName, iceServers: placed.iceServers }, stream);
        ringTimer.current = setTimeout(() => {
          if (groupRef.current?.id === id && !groupRef.current.people.some((person) => person.joined)) leaveGroup("Nobody answered the group call.");
        }, GROUP_RING_FOR);
      })();
    },
    [began, clear, leaveGroup, openGroup, say],
  );

  const accept = useCallback(() => {
    const call = incomingRef.current;
    if (!call || !rtc) return;
    stopRinging();
    setIncoming(null);
    const mine = ++turn.current;
    // On an iPhone showing the call on its own call screen, that screen is told, and the microphone waits
    // until the phone has handed the call its sound.
    const phoneScreen = onPhoneScreen.current.has(call.id);
    if (phoneScreen) callScreenAnswered(call.id);
    if (call.group) {
      setGroup({ id: call.id, title: call.title ?? `${call.name}'s group call`, video: call.video, since: null, people: [{ userId: call.from, name: call.name, joined: false, muted: false, stream: null }] });
      void (async () => {
        if (phoneScreen) await callScreenSound();
        const media = await openMedia(call.video);
        if (!media) {
          void leaveGroupCall({ id: call.id, outcome: "declined" }).catch(() => undefined);
          if (mine === turn.current) clear();
          return say("Allow the microphone for this app to answer calls.");
        }
        try {
          const joined = await joinGroupCall({ id: call.id });
          if (!joined.ok || !joined.callId) throw new Error(joined.message);
          if (mine !== turn.current) {
            stopStream(media.stream);
            return void leaveGroupCall({ id: call.id, outcome: "left" }).catch(() => undefined);
          }
          began(media.stream, true);
          setGroup((now) => (now ? { ...now, title: call.title ?? joined.title, video: media.video, people: joined.people.map((person) => ({ ...person, joined: false, muted: false, stream: null })) } : now));
          openGroup({ id: call.id, me: joined.me, myName: joined.myName, iceServers: joined.iceServers }, media.stream);
        } catch (error) {
          stopStream(media.stream);
          if (mine === turn.current) clear();
          say(error instanceof Error && !("status" in error) ? error.message : "We could not join the call. Check your connection.");
        }
      })();
      return;
    }
    setActive({ id: call.id, name: call.name, outgoing: false, video: call.video, phase: "connecting", since: null });
    void (async () => {
      if (phoneScreen) await callScreenSound();
      const media = await openMedia(call.video);
      if (!media) {
        close(call.id, "declined");
        if (mine === turn.current) clear();
        return say("Allow the microphone for this app to answer calls.");
      }
      const { stream, video } = media;
      try {
        const held = heldCallServers();
        const answered = await answerCall({ id: call.id, ...(held ? { ownServers: true } : {}) });
        if (!answered.ok) throw new Error(answered.message);
        if (mine !== turn.current) {
          stopStream(stream);
          return close(call.id, "ended");
        }
        began(stream, video);
        setActive((now) => (now ? { ...now, video } : now));
        await connect({ id: call.id, me: answered.me, peer: call.from, name: call.name, caller: false, iceServers: held ?? answered.iceServers }, stream);
      } catch (error) {
        stopStream(stream);
        if (mine === turn.current) clear();
        say(error instanceof Error && error.message === "This call has already ended." ? error.message : "We could not answer the call. Check your connection.");
      }
    })();
  }, [began, clear, close, connect, openGroup, say, stopRinging]);

  const decline = useCallback(() => {
    const call = incomingRef.current;
    if (!call) return;
    stopRinging();
    setIncoming(null);
    if (call.group) void leaveGroupCall({ id: call.id, outcome: "declined" }).catch(() => undefined);
    else close(call.id, "declined");
  }, [close, stopRinging]);

  /** Answers the call with this number, also one the app is not showing yet. False when it could not be answered. */
  const answerById = useCallback(
    async (id: string): Promise<boolean> => {
      if (activeRef.current?.id === id || groupRef.current?.id === id) return true;
      if (incomingRef.current?.id !== id) {
        if (activeRef.current || groupRef.current) return false;
        try {
          const found = await getIncomingCall();
          const next: Incoming | null =
            found.call?.id === id
              ? { group: false, id, from: found.call.callerId, name: found.call.name, video: found.call.video }
              : found.group?.id === id
                ? { group: true, id, from: found.group.hostId, name: found.group.name, title: found.group.title, video: found.group.video }
                : null;
          if (!next) {
            say("This call has already ended.");
            return false;
          }
          handled.current.add(id);
          incomingRef.current = next;
          setIncoming(next);
        } catch {
          say("We could not answer the call. Check your connection.");
          return false;
        }
      }
      accept();
      return true;
    },
    [accept, say],
  );

  // Answer or Decline pressed on the ringing notification, also one that arrived while the app was closed.
  const alertWaiting = useRef<NotificationEvent | null>(null);
  const onCallAlert = useCallback(
    async (event: NotificationEvent) => {
      // A plain tap opens the app, where the call is shown ringing.
      if (event.action !== "answer" && event.action !== "decline") return;
      if (!ready) return void (alertWaiting.current = event);
      const id = String(event.data["callId"] ?? event.id);
      void alerts.done(id, "calls");
      const shown = incomingRef.current?.id === id;
      if (event.action === "decline") {
        handled.current.add(id);
        if (shown) return decline();
        if (event.data["group"] === true) void leaveGroupCall({ id, outcome: "declined" }).catch(() => undefined);
        else close(id, "declined");
        return;
      }
      await answerById(id);
    },
    [answerById, close, decline, ready],
  );
  alerts.useAction("call", (event) => void onCallAlert(event));
  useEffect(() => {
    const event = alertWaiting.current;
    if (!ready || !event) return;
    alertWaiting.current = null;
    void onCallAlert(event);
  }, [onCallAlert, ready]);

  const hangUp = useCallback(() => {
    if (groupRef.current) return leaveGroup(null);
    const current = activeRef.current;
    if (!current) return;
    link.current?.close(true);
    close(current.id, "ended");
    clear();
  }, [clear, close, leaveGroup]);

  const toggleMute = useCallback(() => {
    setMuted((was) => {
      link.current?.setMuted(!was);
      groupLink.current?.setMuted(!was);
      return !was;
    });
  }, []);

  const toggleSpeaker = useCallback(() => {
    // A browser has no earpiece, and an older installed app cannot switch: say so instead of pretending.
    if (!rtc?.speakerControl) return say(rtc ? "The sound already plays aloud on this device." : CALLS_UNAVAILABLE);
    setSpeaker((was) => {
      rtc?.setSpeaker(!was);
      return !was;
    });
  }, [say]);

  const toggleCamera = useCallback(() => {
    setCamera((was) => {
      link.current?.setCamera(!was);
      groupLink.current?.setCamera(!was);
      return !was;
    });
  }, []);

  const flipCamera = useCallback(() => {
    if (!local || !rtc?.flipCamera(local)) say("This device cannot switch cameras during a call.");
  }, [local, say]);

  // Looks for a call ringing for this person while the app is open.
  useEffect(() => {
    handled.current = new Set();
    if (!ready) return;
    let stopped = false;
    // `fromPhoneScreen` names a call the iPhone's own call screen is ringing for: it is looked up even while the
    // app is in the background, so the app can stop that screen when the caller gives up.
    const look = async (fromPhoneScreen?: string, triesLeft = 3) => {
      if (stopped || (!fromPhoneScreen && AppState.currentState !== "active")) return;
      const known = (id: string) => incomingRef.current?.id === id || activeRef.current?.id === id || groupRef.current?.id === id;
      if (busy()) {
        // On another call already: the one on the call screen is turned away.
        if (fromPhoneScreen && !known(fromPhoneScreen)) dropFromPhoneScreen(fromPhoneScreen, "unanswered");
        return;
      }
      try {
        const found = await getIncomingCall();
        const next: Incoming | null = found.call
          ? { group: false, id: found.call.id, from: found.call.callerId, name: found.call.name, video: found.call.video }
          : found.group
            ? { group: true, id: found.group.id, from: found.group.hostId, name: found.group.name, title: found.group.title, video: found.group.video }
            : null;
        // Nothing is ringing and no call is on: a phone opened over its lock for a call gets the lock back.
        if (!stopped && !next && !busy()) lockScreen(false);
        // The call on the phone's call screen is no longer ringing (the caller gave up before the app looked).
        if (fromPhoneScreen && !known(fromPhoneScreen) && (next?.id !== fromPhoneScreen || handled.current.has(fromPhoneScreen))) dropFromPhoneScreen(fromPhoneScreen, "unanswered");
        if (stopped || !next || handled.current.has(next.id) || busy()) return;
        handled.current.add(next.id);
        setIncoming(next);
        // The app rings from here, so the alert that rang the closed or locked phone is taken down: one ring, not two.
        void alerts.done(next.id, "calls").catch(() => undefined);
        const ring = () => {
          impact();
          rtc?.ringtone(true);
          Vibration.vibrate([0, 700, 1300], true);
          setPlanned([{ id: next.id, kind: "call", title: `${next.name} is calling`, body: next.group ? "Group call. Open to join." : "Open to answer.", at: new Date(Date.now() + 1000) }]);
        };
        // An iPhone rings on its own call screen; the app rings itself only when that screen does not come.
        const who = whoRings(onPhoneScreen.current.has(next.id), hasCallScreen && ringsOnCallScreen());
        if (who === "app") ring();
        else if (who === "app-later") {
          if (ownRing.current) clearTimeout(ownRing.current);
          ownRing.current = setTimeout(() => {
            ownRing.current = null;
            if (incomingRef.current?.id === next.id && !onPhoneScreen.current.has(next.id)) ring();
          }, OWN_RING_AFTER_MS);
        }
      } catch {
        // Looked for again at the next turn; a call on the phone's call screen is asked about again shortly.
        if (fromPhoneScreen && triesLeft > 0 && !stopped) setTimeout(() => void look(fromPhoneScreen, triesLeft - 1), 1500);
      }
    };
    void look();
    lookNow.current = (fromPhoneScreen) => void look(fromPhoneScreen);
    const timer = setInterval(() => void look(), LOOK_EVERY);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      // The phone may have brought the app up over the lock for a call while it was away.
      overLock.current = null;
      void look();
    });
    return () => {
      stopped = true;
      lookNow.current = () => undefined;
      clearInterval(timer);
      subscription.remove();
    };
  }, [ready, email, lockScreen, dropFromPhoneScreen]);

  const onCall = !!incoming || !!active || !!group;
  const settled = phase.kind !== "loading";

  // ---- The iPhone's own call screen ----

  // What the person did on it. Until someone is signed in it is kept, since the phone starts the app for a call.
  const screenWaiting = useRef<Exclude<CallScreenAction, { type: "audio" }>[]>([]);
  const onPhoneAction = useRef<(action: Exclude<CallScreenAction, { type: "audio" }>) => void>(() => undefined);
  onPhoneAction.current = (action) => {
    const id = action.callId;
    if (!ready) {
      // Nobody is signed in to take it: the call screen closes.
      if (settled) callScreenEnd(id, "failed");
      else screenWaiting.current.push(action);
      return;
    }
    const inIt = activeRef.current?.id === id || groupRef.current?.id === id;
    if (action.type === "incoming") {
      onPhoneScreen.current.add(id);
      // Already answered in the app: the call screen stops ringing and shows the call in progress.
      if (inIt) return callScreenAnswered(id);
      // The app was ringing for it: the phone's own screen rings from here, one ring, not two.
      if (incomingRef.current?.id === id) return stopRinging();
      return lookNow.current(id);
    }
    if (action.type === "mute") {
      if (!inIt) return;
      setMuted(action.muted);
      link.current?.setMuted(action.muted);
      groupLink.current?.setMuted(action.muted);
      return;
    }
    if (action.type === "answer") {
      void answerById(id).then((answered) => {
        if (!answered) dropFromPhoneScreen(id, "failed");
      });
      return;
    }
    // Declined while ringing, or hung up, on the call screen: it has closed itself.
    onPhoneScreen.current.delete(id);
    if (incomingRef.current?.id === id) return decline();
    if (inIt) return hangUp();
    handled.current.add(id);
    if (action.group) void leaveGroupCall({ id, outcome: action.type === "decline" ? "declined" : "left" }).catch(() => undefined);
    else close(id, action.type === "decline" ? "declined" : "ended");
  };
  useEffect(() => watchCallScreen((action) => onPhoneAction.current(action)), []);
  useEffect(() => {
    if (!settled) return;
    const held = screenWaiting.current;
    screenWaiting.current = [];
    for (const action of held) onPhoneAction.current(action);
    if (ready) return;
    for (const id of onPhoneScreen.current) callScreenEnd(id, "failed");
    onPhoneScreen.current.clear();
  }, [ready, settled]);

  // The call the app is showing is over (the caller gave up, it was declined or hung up here): its call screen closes.
  const shownId = incoming?.id ?? (active?.id || group?.id || null);
  useEffect(() => {
    if (!shownId) return;
    return () => {
      if (onPhoneScreen.current.has(shownId)) dropFromPhoneScreen(shownId, "remote");
    };
  }, [shownId, dropFromPhoneScreen]);

  // On a call the phone's call screen knows nothing about (one this person placed): another is turned away there.
  const inOwnCall = !!active || !!group;
  useEffect(() => {
    callScreenBusy(inOwnCall && !(shownId && onPhoneScreen.current.has(shownId)));
  }, [inOwnCall, shownId]);
  useEffect(() => {
    if (onCall) lockScreen(true);
    // The call is over, or nobody is signed in to take one.
    else if (overLock.current === true || (settled && !ready)) lockScreen(false);
  }, [onCall, ready, settled, lockScreen]);

  // Stops ringing when the caller gives up before this person answers.
  const incomingId = incoming?.id ?? null;
  const incomingGroup = incoming?.group ?? false;
  useEffect(() => {
    if (!incomingId) return;
    const started = Date.now();
    const check = async () => {
      try {
        // A call that has rung far past the caller's own limit was never closed: it stops here regardless.
        const gone = incomingGroup
          ? (await getGroupCallState({ id: incomingId })).over || Date.now() - started > GROUP_RING_FOR
          : rungOut(started, Date.now()) || (await getCallState({ id: incomingId })).status !== "ringing";
        if (!gone || incomingRef.current?.id !== incomingId) return;
        const name = incomingRef.current.name;
        stopRinging();
        setIncoming(null);
        say(`Missed ${incomingGroup ? "group call" : "call"} from ${name}`);
      } catch {
        // Checked again at the next turn.
      }
    };
    checkIncoming.current = () => void check();
    const timer = setInterval(() => void check(), WATCH_EVERY);
    return () => {
      clearInterval(timer);
      checkIncoming.current = () => undefined;
    };
  }, [incomingGroup, incomingId, say, stopRinging]);

  // Follows the saved record of the call in progress, in case the other side's goodbye never arrives.
  const activeId = active?.id || null;
  useEffect(() => {
    if (!activeId) return;
    const check = async () => {
      try {
        const state = await getCallState({ id: activeId });
        const current = activeRef.current;
        if (!current || current.id !== activeId) return;
        if (state.status === "active" && (current.phase === "calling" || current.phase === "ringing")) setActive({ ...current, phase: "connecting" });
        if (state.over) over(state.status === "declined" ? `${current.name} declined the call` : "Call ended", false);
      } catch {
        // Checked again at the next turn.
      }
    };
    checkActive.current = () => void check();
    const timer = setInterval(() => void check(), WATCH_EVERY);
    return () => {
      clearInterval(timer);
      checkActive.current = () => undefined;
    };
  }, [activeId, over]);

  // An answered call that never connects is given up, so nobody is left looking at Connecting.
  // For the person answering, the time counts from when their microphone is open.
  const connectingId = active && active.phase === "connecting" && local ? active.id : null;
  useEffect(() => {
    if (!connectingId) return;
    const timer = setTimeout(() => over("The call could not connect. Check your network and try again.", true), CONNECT_FOR_MS);
    return () => clearTimeout(timer);
  }, [connectingId, over]);

  // The connection details are fetched ahead and renewed while the app is open, so no call waits for them.
  useEffect(() => {
    if (!ready) return dropCallServers();
    if (!rtc) return;
    warmCallServers();
    const timer = setInterval(() => {
      if (AppState.currentState === "active") warmCallServers();
    }, SERVERS_RENEW_MS);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") warmCallServers();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [ready, email]);

  // The ringing tone stops the moment the colleague answers.
  const waiting = !!active && ringsBack(active.phase, active.outgoing);
  useEffect(() => {
    if (!waiting) rtc?.ringback(false);
  }, [waiting]);

  // Follows who has joined the group call, and connects to anyone whose hello was missed.
  const groupId = group?.id || null;
  useEffect(() => {
    if (!groupId) return;
    let everJoined = false;
    const watch = async () => {
      try {
        const state = await getGroupCallState({ id: groupId });
        if (groupRef.current?.id !== groupId) return;
        if (state.over) return leaveGroup("The group call has ended.");
        const inCall = state.people.filter((person) => person.joined);
        groupLink.current?.meet(inCall.map((person) => person.userId));
        setGroup((now) => {
          if (!now) return now;
          const known = new Map(now.people.map((person) => [person.userId, person]));
          return { ...now, people: state.people.map((person) => ({ muted: false, stream: null, ...known.get(person.userId), userId: person.userId, name: person.name, joined: person.joined && (known.get(person.userId)?.joined ?? false) })) };
        });
        if (inCall.length > 0) everJoined = true;
        // Everyone else has gone: the call is over for this person too.
        else if (everJoined) leaveGroup("Everyone has left the call.");
      } catch {
        // Checked again at the next turn.
      }
    };
    void watch();
    checkGroup.current = () => void watch();
    const timer = setInterval(() => void watch(), GROUP_WATCH_EVERY);
    return () => {
      clearInterval(timer);
      checkGroup.current = () => undefined;
    };
  }, [groupId, leaveGroup]);

  // Signing out never leaves a call or a ring behind.
  useEffect(() => {
    if (ready) return;
    if (groupRef.current) leaveGroup(null);
    const current = activeRef.current;
    if (current) {
      link.current?.close(true);
      close(current.id, "ended");
      clear();
    }
    stopRinging();
    setIncoming(null);
  }, [ready, clear, close, leaveGroup, stopRinging]);
  useEffect(
    () => () => {
      rtc?.ringtone(false);
      Vibration.cancel();
    },
    [],
  );

  const value = useMemo(() => ({ startCall, startGroupCall, available: !!rtc, inCall: !!active || !!group || !!incoming }), [startCall, startGroupCall, active, group, incoming]);
  const video = group ? group.video : (active?.video ?? false);
  const controls = (
    <>
      <RoundButton small label={speaker ? "Speaker on" : "Speaker"} symbol={speaker ? "speaker" : "earpiece"} tone="plain" on={speaker} onPress={toggleSpeaker} />
      <RoundButton small label={muted ? "Unmute" : "Mute"} symbol={muted ? "muted" : "mute"} tone="plain" on={muted} onPress={toggleMute} />
      {video ? <RoundButton small label={camera ? "Camera off" : "Camera on"} symbol={camera ? "camera" : "cameraOff"} tone="plain" on={!camera} onPress={toggleCamera} /> : null}
      {video ? <RoundButton small label="Flip" symbol="flip" tone="plain" onPress={flipCamera} /> : null}
      <RoundButton small label={group ? "Leave" : "End call"} symbol="decline" tone="end" onPress={hangUp} />
    </>
  );

  // Only a call this person is in can be minimised; one ringing in always shows in full.
  const barred = minimised && !incoming && (!!active || !!group);
  const minimise = () => setMinimised(true);
  // The bar takes the status bar's space, so the screens under it must not leave that space a second time.
  const screenInsets = useMemo(() => (barred ? { ...insets, top: 0 } : insets), [barred, insets]);

  return (
    <CallContext.Provider value={value}>
      {barred ? (
        <CallBar
          name={group ? group.title : (active?.name ?? "")}
          line={group ? (group.since ? null : "Calling") : active ? callLine(active.phase, active.video) : null}
          since={group ? group.since : (active?.since ?? null)}
          muted={muted}
          topInset={insets.top}
          onOpen={() => setMinimised(false)}
        />
      ) : null}
      <SafeAreaInsetsContext.Provider value={screenInsets}>
        <View style={{ flex: 1 }}>{children}</View>
      </SafeAreaInsetsContext.Provider>
      {/* Android's back button minimises a call in progress; it never dismisses one that is ringing in. */}
      <Modal visible={!!incoming || ((!!active || !!group) && !minimised)} animationType="slide" statusBarTranslucent onRequestClose={() => (incoming ? undefined : minimise())}>
        {incoming ? (
          <CallScreen
            name={incoming.group && incoming.title ? incoming.title : incoming.name}
            line={incoming.group ? `${incoming.name} is inviting you to a group ${incoming.video ? "video" : "voice"} call` : incoming.video ? "Incoming video call" : "Incoming voice call"}
            note={rtc ? null : CALLS_UNAVAILABLE}
          >
            <RoundButton label="Decline" symbol="decline" tone="end" onPress={decline} />
            {rtc ? <RoundButton label={incoming.group ? "Join" : "Answer"} symbol="answer" tone="go" onPress={accept} /> : null}
          </CallScreen>
        ) : group ? (
          <GroupCallScreen title={group.title} since={group.since} people={group.people} local={camera ? local : null} onMinimise={minimise}>
            {controls}
          </GroupCallScreen>
        ) : active ? (
          <CallScreen
            name={active.name}
            line={callLine(active.phase, active.video)}
            since={active.since}
            note={null}
            remote={active.video ? remote : null}
            local={active.video && camera ? local : null}
            onMinimise={minimise}
          >
            {controls}
          </CallScreen>
        ) : null}
      </Modal>
    </CallContext.Provider>
  );
}
