import { NativeModules } from "react-native";
import type * as WebRTCModule from "react-native-webrtc";

import type { PeerLike, Rtc, StreamLike } from "./call-types";

// Voice calls need the phone's own calling module. An installed app from before calls were added does not
// have it, so it is loaded only when present and calls show as unavailable otherwise.
const WebRTC: typeof WebRTCModule | null = NativeModules?.["WebRTCModule"] ? require("react-native-webrtc") : null;

export const rtc: Rtc | null = WebRTC
  ? {
      peer: (iceServers) => new WebRTC.RTCPeerConnection({ iceServers }) as unknown as PeerLike,
      microphone: async () => (await WebRTC.mediaDevices.getUserMedia({ audio: true, video: false })) as unknown as StreamLike,
      description: (value) => new WebRTC.RTCSessionDescription(value),
      candidate: (value) => new WebRTC.RTCIceCandidate(value),
      // The phone plays the other person's voice by itself.
      play: () => () => undefined,
    }
  : null;
