import { createElement, useEffect, useRef } from "react";
import { type StyleProp, StyleSheet, type ViewStyle } from "react-native";

import type { StreamLike } from "@/lib/call-types";
import { brand } from "@/lib/theme";

/** The picture of a video call in Quick view: the browser's own video element, silent because the voice plays separately. */
export function VideoView({ stream, mirror = false, style }: { stream: StreamLike | null; mirror?: boolean; style?: StyleProp<ViewStyle> }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream as unknown as MediaStream | null;
    if (stream) void video.play().catch(() => undefined);
  }, [stream]);
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  return createElement("video", {
    ref,
    muted: true,
    autoPlay: true,
    playsInline: true,
    style: { ...flat, objectFit: "cover", transform: mirror ? "scaleX(-1)" : undefined, backgroundColor: brand.deep },
  });
}
