import type { PeerLike, Rtc, StreamLike } from "./call-types";

// The same two-note "ring ring" as the website: two seconds on, four seconds off.
let tone: { stop: () => void } | null = null;
function ringback(on: boolean) {
  tone?.stop();
  tone = null;
  if (!on) return;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    const ctx = new Ctx();
    const ring = () => {
      const start = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.03);
      gain.gain.setValueAtTime(0.12, start + 1.95);
      gain.gain.linearRampToValueAtTime(0, start + 2);
      gain.connect(ctx.destination);
      for (const frequency of [440, 480]) {
        const note = ctx.createOscillator();
        note.frequency.value = frequency;
        note.connect(gain);
        note.start(start);
        note.stop(start + 2);
      }
    };
    ring();
    const timer = setInterval(ring, 6000);
    tone = {
      stop: () => {
        clearInterval(timer);
        void ctx.close().catch(() => undefined);
      },
    };
  } catch {
    // A browser that refuses sound never stops the call itself.
  }
}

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
        ringback,
      };
