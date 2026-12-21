import { NativeModules, type StyleProp, View, type ViewStyle } from "react-native";
import type * as WebRTCModule from "react-native-webrtc";

import type { StreamLike } from "@/lib/call-types";

// The picture of a video call. Loaded only when the installed app has the calling module.
const WebRTC: typeof WebRTCModule | null = NativeModules?.["WebRTCModule"] ? require("react-native-webrtc") : null;

export function VideoView({ stream, mirror = false, style }: { stream: StreamLike | null; mirror?: boolean; style?: StyleProp<ViewStyle> }) {
  const url = (stream as unknown as { toURL?: () => string } | null)?.toURL?.();
  if (!WebRTC || !url) return <View style={style} />;
  return <WebRTC.RTCView streamURL={url} mirror={mirror} objectFit="cover" zOrder={mirror ? 1 : 0} style={style as never} />;
}
