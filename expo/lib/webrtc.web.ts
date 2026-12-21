import type { PeerLike, Rtc, StreamLike } from "./call-types";

// Quick view runs in a browser, which has voice calling built in.
export const rtc: Rtc | null =
  typeof RTCPeerConnection === "undefined" || !navigator.mediaDevices
    ? null
    : {
        peer: (iceServers) => new RTCPeerConnection({ iceServers }) as unknown as PeerLike,
        microphone: async () => (await navigator.mediaDevices.getUserMedia({ audio: true, video: false })) as unknown as StreamLike,
        description: (value) => new RTCSessionDescription(value),
        candidate: (value) => new RTCIceCandidate(value),
        play: (stream) => {
          const audio = new Audio();
          audio.srcObject = stream as unknown as MediaStream;
          void audio.play().catch(() => undefined);
          return () => {
            audio.pause();
            audio.srcObject = null;
          };
        },
      };
