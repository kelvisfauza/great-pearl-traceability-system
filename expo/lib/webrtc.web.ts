import type { PeerLike, Rtc, StreamLike } from "./call-types";

type Sound = { stop: () => void } | null;

/** Plays notes over and over: each is [frequency, start in seconds, length in seconds] within one round. */
function loop(notes: [number, number, number][], every: number, loud: number): Sound {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    const ctx = new Ctx();
    const round = () => {
      const start = ctx.currentTime;
      for (const [frequency, at, length] of notes) {
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, start + at);
        gain.gain.linearRampToValueAtTime(loud, start + at + 0.02);
        gain.gain.setValueAtTime(loud, start + at + length - 0.05);
        gain.gain.linearRampToValueAtTime(0, start + at + length);
        gain.connect(ctx.destination);
        const note = ctx.createOscillator();
        note.frequency.value = frequency;
        note.connect(gain);
        note.start(start + at);
        note.stop(start + at + length);
      }
    };
    round();
    const timer = setInterval(round, every * 1000);
    return {
      stop: () => {
        clearInterval(timer);
        void ctx.close().catch(() => undefined);
      },
    };
  } catch {
    // A browser that refuses sound never stops the call itself.
    return null;
  }
}

// What the caller hears: the same two-note "ring ring" as the website, two seconds on, four seconds off.
let back: Sound = null;
function ringback(on: boolean) {
  back?.stop();
  back = on ? loop([[440, 0, 2], [480, 0, 2]], 6, 0.12) : null;
}

// What the person being called hears in the preview: a bright rising ring, close to the phone's own ringtone.
let tone: Sound = null;
function ringtone(on: boolean) {
  tone?.stop();
  tone = on ? loop([[1318.5, 0, 0.14], [987.8, 0.14, 0.14], [1174.7, 0.28, 0.14], [1318.5, 0.42, 0.4], [1318.5, 1.5, 0.14], [987.8, 1.64, 0.14], [1174.7, 1.78, 0.14], [1318.5, 1.92, 0.4]], 4, 0.3) : null;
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
        ringtone,
      };

/** Only an iPhone has a call screen of its own that hands a call its sound. */
export function systemCallAudio(_on: boolean): void {}
