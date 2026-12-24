import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { callClock } from "@/lib/call-signal";
import type { StreamLike } from "@/lib/call-types";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";

import { VideoView } from "./VideoView";

export function initials(name: string) {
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

const hasPicture = (stream: StreamLike | null | undefined) => !!stream && stream.getVideoTracks().length > 0;

/** Counts a call's length once it has started. */
function useClock(since: number | null) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!since) return;
    const timer = setInterval(() => setTick((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [since]);
  return since ? callClock((Date.now() - since) / 1000) : "";
}

/** A call with one person: their name and, on a video call, their picture behind it with your own in the corner. */
export function CallScreen({
  name,
  line,
  since = null,
  note,
  remote = null,
  local = null,
  onMinimise,
  children,
}: {
  name: string;
  line: string | null;
  since?: number | null;
  note: string | null;
  remote?: StreamLike | null;
  local?: StreamLike | null;
  /** Shrinks the call to the bar at the top, so the rest of the app can be used. Absent while a call is still ringing in. */
  onMinimise?: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const clock = useClock(since);
  const status = line ?? clock;
  const picture = hasPicture(remote);
  return (
    <View className="flex-1 bg-brand-emerald" style={{ paddingTop: insets.top + space.pause, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }}>
      <LinearGradient colors={[brand.emerald, brand.deep]} style={StyleSheet.absoluteFill} />
      {picture ? <VideoView stream={remote} style={StyleSheet.absoluteFill} /> : null}
      {picture ? <LinearGradient colors={[`${brand.deep}99`, `${brand.deep}00`, `${brand.deep}cc`]} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} /> : null}
      {hasPicture(local) ? (
        <View accessibilityLabel="Your camera" className="absolute overflow-hidden rounded-card" style={{ top: insets.top + space.item, right: space.margin, width: 104, height: 148 }}>
          <VideoView stream={local} mirror style={{ width: 104, height: 148 }} />
        </View>
      ) : null}
      {onMinimise ? <MinimiseButton top={insets.top + space.stack} onPress={onMinimise} /> : null}
      <View className="flex-1 items-center">
        {picture ? null : (
          <View className="h-[112px] w-[112px] items-center justify-center rounded-full bg-brand-cream/15">
            <Text className="font-display text-brand-cream" style={{ fontSize: 44, lineHeight: 52 }}>
              {initials(name)}
            </Text>
          </View>
        )}
        <Text accessibilityRole="header" className={`${picture ? "" : "mt-group "}text-center font-display text-brand-cream`} style={{ fontSize: picture ? 24 : 30, lineHeight: picture ? 30 : 38 }}>
          {name}
        </Text>
        <Text accessibilityLiveRegion="polite" className="mt-stack text-center text-lg text-brand-cream/80">
          {status}
        </Text>
        {note ? <Text className="mt-group text-center text-brand-cream/80">{note}</Text> : null}
      </View>
      <View className="flex-row flex-wrap items-start justify-evenly gap-y-item">{children}</View>
    </View>
  );
}

export interface GroupPerson {
  userId: string;
  name: string;
  joined: boolean;
  muted: boolean;
  stream: StreamLike | null;
}

/** A group call: one tile per person, showing their picture on a video call and whether they have joined. */
export function GroupCallScreen({ title, since, people, local, onMinimise, children }: { title: string; since: number | null; people: GroupPerson[]; local: StreamLike | null; onMinimise: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const clock = useClock(since);
  const inCall = people.filter((person) => person.joined).length;
  return (
    <View className="flex-1 bg-brand-emerald" style={{ paddingTop: insets.top + space.item, paddingBottom: insets.bottom + space.group }}>
      <LinearGradient colors={[brand.emerald, brand.deep]} style={StyleSheet.absoluteFill} />
      <MinimiseButton top={insets.top + space.stack} onPress={onMinimise} />
      <Text accessibilityRole="header" className="px-[60px] text-center font-display text-brand-cream" style={{ fontSize: 24, lineHeight: 30 }}>
        {title}
      </Text>
      <Text accessibilityLiveRegion="polite" className="mt-inline text-center text-brand-cream/80">
        {inCall === 0 ? "Calling" : `${inCall + 1} in the call${clock ? `, ${clock}` : ""}`}
      </Text>
      <ScrollView contentContainerStyle={{ padding: space.margin, flexDirection: "row", flexWrap: "wrap", gap: space.stack, justifyContent: "center" }}>
        <Tile name="You" line={null} stream={local} mirror />
        {people.map((person) => (
          <Tile key={person.userId} name={person.name} line={person.joined ? (person.muted ? "Muted" : null) : "Ringing"} stream={person.joined ? person.stream : null} />
        ))}
      </ScrollView>
      <View className="flex-row flex-wrap items-start justify-evenly gap-y-item px-2">{children}</View>
    </View>
  );
}

function MinimiseButton({ top, onPress }: { top: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Minimise call"
      onPress={onPress}
      className="absolute z-10 items-center justify-center rounded-full bg-brand-cream/15 active:opacity-70"
      style={{ top, left: space.margin, width: 44, height: 44 }}
    >
      <SymbolView {...SYMBOLS.minimise} size={22} tintColor={brand.cream} />
    </Pressable>
  );
}

/**
 * A minimised call: a bar across the top of every screen with who the call is with and how long it has run.
 * Tapping it opens the call again. It takes the status bar's space, so screens below start right under it.
 */
export function CallBar({ name, line, since, muted, topInset, onOpen }: { name: string; line: string | null; since: number | null; muted: boolean; topInset: number; onOpen: () => void }) {
  const clock = useClock(since);
  const status = [line ?? clock, muted ? "Muted" : null].filter(Boolean).join(", ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Call with ${name}${status ? `, ${status}` : ""}. Return to call`}
      onPress={onOpen}
      className="flex-row items-center gap-stack bg-brand-emerald active:opacity-80"
      style={{ paddingTop: topInset, paddingHorizontal: space.margin, minHeight: topInset + 44 }}
    >
      <StatusBar style="light" />
      <SymbolView {...SYMBOLS.answer} size={18} tintColor={brand.cream} />
      <Text numberOfLines={1} className="flex-1 font-medium text-brand-cream">
        {name}
        {status ? `  ${status}` : ""}
      </Text>
      <Text className="text-brand-cream/80">Tap to return</Text>
    </Pressable>
  );
}

function Tile({ name, line, stream, mirror = false }: { name: string; line: string | null; stream: StreamLike | null; mirror?: boolean }) {
  const picture = hasPicture(stream);
  return (
    <View accessibilityLabel={`${name}${line ? `, ${line}` : ""}`} className="items-center justify-center overflow-hidden rounded-card bg-brand-cream/10" style={{ width: "47%", aspectRatio: 0.85 }}>
      {picture ? <VideoView stream={stream} mirror={mirror} style={StyleSheet.absoluteFill} /> : null}
      {picture ? null : (
        <View className="h-[64px] w-[64px] items-center justify-center rounded-full bg-brand-cream/15">
          <Text className="font-display text-brand-cream" style={{ fontSize: 26, lineHeight: 32 }}>
            {initials(name)}
          </Text>
        </View>
      )}
      <View className={picture ? "absolute bottom-0 left-0 right-0 bg-black/50 px-2 py-1" : "mt-stack px-2"}>
        <Text className="text-center text-brand-cream">{name}</Text>
        {line ? <Text className="text-center text-xs text-brand-cream/80">{line}</Text> : null}
      </View>
    </View>
  );
}

const SYMBOLS = {
  answer: symbolProps("phone.fill"),
  minimise: symbolProps("chevron.down"),
  decline: symbolProps("phone.down.fill", { android: "call_end" }),
  mute: symbolProps("mic"),
  muted: symbolProps("mic.slash"),
  speaker: symbolProps("speaker.wave.2", { android: "volume_up" }),
  earpiece: symbolProps("speaker.slash", { android: "volume_off" }),
  camera: symbolProps("video", { android: "videocam" }),
  cameraOff: symbolProps("video.slash", { android: "videocam_off" }),
  flip: symbolProps("arrow.triangle.2.circlepath", { android: "cameraswitch" }),
} as const;

/** `on` fills the button, for a switch that is active (loudspeaker on, microphone muted). */
export function RoundButton({ label, symbol, tone, on = false, small = false, onPress }: { label: string; symbol: keyof typeof SYMBOLS; tone: "go" | "end" | "plain"; on?: boolean; small?: boolean; onPress: () => void }) {
  const colors = useThemeColors();
  const fill = tone === "go" ? brand.leaf : tone === "end" ? colors.destructive : on ? brand.cream : undefined;
  const size = small ? 56 : 72;
  return (
    <View className="items-center" style={{ minWidth: small ? 64 : 84 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={tone === "plain" ? { selected: on } : {}}
        onPress={onPress}
        className="items-center justify-center rounded-full bg-brand-cream/15 active:opacity-70"
        style={[{ width: size, height: size }, fill ? { backgroundColor: fill } : null]}
      >
        <SymbolView {...SYMBOLS[symbol]} size={small ? 24 : 30} tintColor={tone === "end" ? colors.destructiveForeground : on ? brand.deep : brand.cream} />
      </Pressable>
      <Text className="mt-stack text-center text-xs text-brand-cream">{label}</Text>
    </View>
  );
}
