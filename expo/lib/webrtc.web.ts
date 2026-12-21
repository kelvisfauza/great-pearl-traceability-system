import type { PeerLike, Rtc, StreamLike } from "./call-types";

// Quick view runs in a browser, which has calling built in and always plays aloud.
export const rtc: Rtc | null =
  typeof RTCPeerConnection === "undefined" || !navigator.mediaDevices
    ? null
    : {
        peer: (iceServers) => new RTCPeerConnection({ iceServers }) as unknown as PeerLike,
        media: async (video) => (await navigator.mediaDevices.getUserMedia({ audio: true, video: video ? { facingMode: "user" } : false })) as unknown as StreamLike,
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
        flipCamera: () => false,
        speakerControl: false,
        session: () => undefined,
        setSpeaker: () => undefined,
      };
