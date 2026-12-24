import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

import { AUDIO_WAIT_MS, type CallScreenAction, readAction, readWaiting } from "./callkit-rules";
import { systemCallAudio } from "./webrtc";

/**
 * The iPhone's own full-screen call screen (modules/staff-call-kit): Apple delivers a colleague's call to it
 * even when the phone is locked or the app is closed, it rings and shows Answer and Decline, and the app is told
 * what the person pressed. The module is in the app only from the build that added it; an older installed app
 * keeps the ringing alert.
 */
type Native = {
  address(): Promise<string | null>;
  takeWaiting(): Promise<string>;
  audioActive(): Promise<boolean>;
  answered(callId: string): Promise<void>;
  end(callId: string, reason: string): Promise<void>;
  setBusy(busy: boolean): Promise<void>;
  addListener(event: "onCallAction" | "onVoipAddress", listener: (body: unknown) => void): { remove(): void };
};

const native = Platform.OS === "ios" ? requireOptionalNativeModule<Native>("StaffCallKit") : null;

/** True on an iPhone whose installed app has the call screen. */
export const hasCallScreen = !!native;

/** This phone's calling address, once Apple has given one; null everywhere else. */
export async function callingAddress(): Promise<string | null> {
  if (!native) return null;
  try {
    return (await native.address()) || null;
  } catch {
    return null;
  }
}

/** Apple gives the address a moment after the app starts, and replaces it from time to time. */
export function watchCallingAddress(changed: () => void): () => void {
  if (!native) return () => undefined;
  const sub = native.addListener("onVoipAddress", changed);
  return () => sub.remove();
}

let soundOn = false;
const soundWaiters = new Set<() => void>();

function sound(on: boolean) {
  soundOn = on;
  // The calling module must be told, or it never opens the microphone on a call answered from the lock screen.
  systemCallAudio(on);
  if (!on) return;
  for (const waiter of soundWaiters) waiter();
  soundWaiters.clear();
}

/**
 * Follows the call screen. What it said before the app's code was running (the phone starts the app for a call)
 * is handed over first, in order. Sound on and off is dealt with here; the rest goes to `handler`.
 */
export function watchCallScreen(handler: (action: Exclude<CallScreenAction, { type: "audio" }>) => void): () => void {
  if (!native) return () => undefined;
  const take = (value: unknown) => {
    const action = readAction(value);
    if (!action) return;
    if (action.type === "audio") sound(action.on);
    else handler(action);
  };
  const sub = native.addListener("onCallAction", take);
  native
    .takeWaiting()
    .then((json) => readWaiting(json).forEach(take))
    .catch(() => undefined);
  return () => sub.remove();
}

/** The call was answered in the app, or the app has taken up a call answered on the call screen. */
export function callScreenAnswered(callId: string): void {
  native?.answered(callId).catch(() => undefined);
}

/** The call is over: the call screen closes. `unanswered` when the caller gave up, `failed` when it could not be taken. */
export function callScreenEnd(callId: string, reason: "remote" | "unanswered" | "failed" = "remote"): void {
  native?.end(callId, reason).catch(() => undefined);
}

/** True while the person is on a call the call screen does not know about, so another one is turned away. */
export function callScreenBusy(busy: boolean): void {
  native?.setBusy(busy).catch(() => undefined);
}

/**
 * Waits until the phone has handed the call its sound. The microphone must not be opened before that on a call
 * answered from the lock screen, or the call stays silent. Carries on after a short wait regardless.
 */
export async function callScreenSound(): Promise<void> {
  if (!native || soundOn) return;
  if (await native.audioActive().catch(() => false)) {
    sound(true);
    return;
  }
  await new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      soundWaiters.delete(done);
      resolve();
    };
    const timer = setTimeout(done, AUDIO_WAIT_MS);
    soundWaiters.add(done);
  });
}
