import { requireOptionalNativeModule } from "expo";
import type * as ExpoAudio from "expo-audio";
import { Platform } from "react-native";

import type { PickedFile } from "./attach-types";

// Recording and playing a voice note use a part an installed app from before voice notes does not have, so it is
// loaded only when present and the buttons say so otherwise. Quick view records through the browser.
const Audio: typeof ExpoAudio | null =
  Platform.OS === "web" || requireOptionalNativeModule("ExpoAudio")
    ? require("expo-audio")
    : null;

export const voiceAvailable = !!Audio;
/** The longest voice note, in seconds; the server's rules name the same limit. */
export const VOICE_MAX_SECONDS = 300;

type Recorder = InstanceType<typeof ExpoAudio.AudioModule.AudioRecorder>;
type Player = ReturnType<typeof ExpoAudio.createAudioPlayer>;

let recorder: Recorder | null = null;
let startedAt = 0;

const quiet = async (work: () => unknown) => {
  try {
    await work();
  } catch {
    // A recorder or player that is already gone needs nothing more.
  }
};

async function dropRecorder() {
  const old = recorder;
  recorder = null;
  if (!old) return;
  await quiet(() => (old.isRecording ? old.stop() : undefined));
  await quiet(() => old.release());
  await quiet(() => Audio?.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }));
}

/**
 * A recorder for speech: one channel at a modest rate, so five minutes stays well under the attachment limit.
 * The recorder takes one platform's settings laid flat, which the package's own hook does before creating one;
 * in a browser the recorder goes by another name.
 */
function makeRecorder(audio: typeof ExpoAudio): Recorder {
  const preset = audio.RecordingPresets.HIGH_QUALITY;
  const shared = { extension: preset.extension, sampleRate: preset.sampleRate, numberOfChannels: 1, bitRate: 64000, isMeteringEnabled: false };
  const flat = Platform.OS === "ios" ? { ...shared, ...preset.ios } : Platform.OS === "android" ? { ...shared, ...preset.android } : { ...shared, ...preset.web };
  const parts = audio.AudioModule as unknown as Record<"AudioRecorder" | "AudioRecorderWeb", (new (options: object) => Recorder) | undefined>;
  const Make = parts.AudioRecorder ?? parts.AudioRecorderWeb;
  if (!Make) throw new Error("No recorder");
  return new Make(flat);
}

export type VoiceStart = "recording" | "unavailable" | "denied" | "failed";

/** Asks for the microphone and starts recording a voice note. */
export async function startVoiceNote(): Promise<VoiceStart> {
  if (!Audio) return "unavailable";
  try {
    const allowed = await Audio.requestRecordingPermissionsAsync();
    if (!allowed.granted) return "denied";
    stopVoice();
    await dropRecorder();
    await Audio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    const next = makeRecorder(Audio);
    recorder = next;
    await next.prepareToRecordAsync();
    next.record();
    startedAt = Date.now();
    return "recording";
  } catch {
    await dropRecorder();
    return "failed";
  }
}

/** How long the voice note being recorded is so far, in seconds. */
export function voiceNoteSeconds(): number {
  return recorder ? Math.max(0, (Date.now() - startedAt) / 1000) : 0;
}

/** Stops recording and hands back the voice note as a file to send; null when nothing usable was recorded. */
export async function finishVoiceNote(): Promise<{ file: PickedFile; seconds: number } | null> {
  const current = recorder;
  if (!current) return null;
  const seconds = voiceNoteSeconds();
  try {
    await current.stop();
    const uri = current.uri;
    if (!uri) return null;
    const blob = await (await fetch(uri)).blob();
    if (blob.size <= 0) return null;
    const web = Platform.OS === "web";
    const mime = web ? (blob.type.split(";")[0] || "audio/webm") : "audio/mp4";
    const ending = mime.includes("webm") ? "webm" : mime.includes("ogg") ? "ogg" : "m4a";
    return { file: { name: `voice-${Date.now()}.${ending}`, mime, bytes: blob.size, blob }, seconds };
  } catch {
    return null;
  } finally {
    await dropRecorder();
  }
}

/** Throws away the voice note being recorded. */
export async function cancelVoiceNote(): Promise<void> {
  await dropRecorder();
}

// ---- Listening ----

export interface VoiceState {
  playing: boolean;
  /** Seconds played so far. */
  position: number;
  /** The note's length in seconds, once the phone knows it. */
  duration: number;
}
type Listener = (state: VoiceState) => void;

// One voice note plays at a time, as in any chat: starting another stops the first.
let player: Player | null = null;
let playingId: string | null = null;
let listener: Listener | null = null;
let subscription: { remove(): void } | null = null;

/** Stops whatever voice note is playing and tells its bubble. */
export function stopVoice(): void {
  const old = player;
  const told = listener;
  player = null;
  playingId = null;
  listener = null;
  subscription?.remove();
  subscription = null;
  if (old) {
    void quiet(() => old.pause());
    void quiet(() => old.remove());
  }
  told?.({ playing: false, position: 0, duration: 0 });
}

/** True while this message's voice note is the one loaded for listening. */
export const voiceIsLoaded = (id: string) => playingId === id && !!player;

/** Plays a message's voice note from its link, or pauses and resumes it when it is already the one loaded. */
export async function toggleVoice(id: string, url: () => Promise<string | null>, onState: Listener): Promise<"ok" | "unavailable" | "missing" | "failed"> {
  if (!Audio) return "unavailable";
  try {
    if (playingId === id && player) {
      listener = onState;
      if (player.playing) player.pause();
      else player.play();
      return "ok";
    }
    stopVoice();
    playingId = id;
    const link = await url();
    // Another note, or leaving the chat, may have taken over while the link was being fetched.
    if (playingId !== id) return "ok";
    if (!link) {
      playingId = null;
      return "missing";
    }
    await Audio.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    const next = Audio.createAudioPlayer({ uri: link }, { updateInterval: 250 });
    player = next;
    listener = onState;
    subscription = next.addListener("playbackStatusUpdate", (status) => {
      if (player !== next) return;
      if (status.didJustFinish) return stopVoice();
      listener?.({ playing: status.playing, position: status.currentTime || 0, duration: Number.isFinite(status.duration) ? status.duration : 0 });
    });
    next.play();
    onState({ playing: true, position: 0, duration: 0 });
    return "ok";
  } catch {
    stopVoice();
    return "failed";
  }
}

/** Minutes and seconds, as a voice note's length is shown. */
export function voiceClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
