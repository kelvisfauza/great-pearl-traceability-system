import { NativeModules, Platform } from "react-native";
import type InCallManagerModule from "react-native-incall-manager";
import type * as WebRTCModule from "react-native-webrtc";

import type { PeerLike, Rtc, StreamLike } from "./call-types";

// Calls need the phone's own calling module. An installed app from before calls were added does not
// have it, so it is loaded only when present and calls show as unavailable otherwise.
const WebRTC: typeof WebRTCModule | null = NativeModules?.["WebRTCModule"] ? require("react-native-webrtc") : null;
// Moves the sound between the earpiece and the loudspeaker; loaded the same careful way.
const InCall: typeof InCallManagerModule | null = NativeModules?.["InCallManager"] ? require("react-native-incall-manager").default : null;

export const rtc: Rtc | null = WebRTC
  ? {
      peer: (iceServers) => new WebRTC.RTCPeerConnection({ iceServers }) as unknown as PeerLike,
      media: async (video) => (await WebRTC.mediaDevices.getUserMedia({ audio: true, video: video ? { facingMode: "user" } : false })) as unknown as StreamLike,
      description: (value) => new WebRTC.RTCSessionDescription(value),
      candidate: (value) => new WebRTC.RTCIceCandidate(value),
      // The phone plays the other person's voice by itself.
      play: () => () => undefined,
      flipCamera: (stream) => {
        const camera = stream.getVideoTracks()[0] as unknown as { _switchCamera?: () => void } | undefined;
        if (!camera?._switchCamera) return false;
        camera._switchCamera();
        return true;
      },
      speakerControl: !!InCall,
      session: (on, speaker) => {
        if (!InCall) return;
        if (on) {
          InCall.start({ media: speaker ? "video" : "audio" });
          InCall.setForceSpeakerphoneOn(speaker);
        } else {
          InCall.stopRingtone();
          InCall.stopRingback();
          InCall.setForceSpeakerphoneOn(false);
          InCall.stop();
        }
      },
      setSpeaker: (on) => InCall?.setForceSpeakerphoneOn(on),
      // Android makes the tone itself; an iPhone plays the tone packed with the app (assets/incallmanager_ringback.mp3).
      ringback: (on) => {
        if (!InCall) return;
        try {
          if (on) InCall.startRingback(Platform.OS === "android" ? "_DTMF_" : "_BUNDLE_");
          else InCall.stopRingback();
        } catch {
          // A missing tone never stops the call itself.
        }
      },
      // The ringtone packed with the app (assets/incallmanager_ringtone.mp3), at the phone's ring volume and
      // quiet when the phone is on silent. An Android app from before it was packed plays the phone's own ringtone.
      ringtone: (on) => {
        if (!InCall) return;
        try {
          if (on) InCall.startRingtone("_BUNDLE_", [], "default", 0);
          else InCall.stopRingtone();
        } catch {
          // A missing ringtone never stops the call itself; the phone still vibrates.
        }
      },
    }
  : null;

/**
 * The iPhone's own call screen switches a call's sound on and off (lib/callkit.ts); the calling module has to be
 * told each time, or it never opens the microphone on a call answered from the lock screen.
 */
export function systemCallAudio(on: boolean): void {
  if (Platform.OS !== "ios" || !WebRTC?.RTCAudioSession) return;
  try {
    if (on) WebRTC.RTCAudioSession.audioSessionDidActivate();
    else WebRTC.RTCAudioSession.audioSessionDidDeactivate();
  } catch {
    // The call carries on; the sound is then the calling module's own to start.
  }
}
