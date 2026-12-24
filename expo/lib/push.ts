import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { forgetPushDevice, registerPushDevice } from "@/lib/api.gen";
import { callingAddress, watchCallingAddress } from "@/lib/callkit";
import { saveDue } from "@/lib/push-rules";

/**
 * The channel a call from a closed app rings on; the phone tells the server it has it (src/lib/pushNote.ts).
 * Android never lets a channel's sound change once made, so the louder ringtone has a channel of its own
 * and the first one is removed.
 */
export const RING_CHANNEL = "calls-loud";
const OLD_RING_CHANNEL = "ring";
/** Bundled by the notifications plugin in app.json. */
const RING_SOUND = "call_ringtone.wav";

// Android phones are rung through Firebase and iPhones through Apple; the server keeps an iPhone's address
// only once the company's Apple push key is saved, and answers `ok: false` until then.
const platform = Platform.OS === "ios" ? "ios" : "android";
const supported = Platform.OS === "android" || Platform.OS === "ios";
let saved: string | null = null;
// An iPhone's calling address, which opens the phone's own call screen; saved beside the push address.
let savedCalling: string | null = null;

/** True once the server holds this iPhone's calling address: calls then ring on the phone's own call screen. */
export const ringsOnCallScreen = (): boolean => savedCalling !== null;

async function ringChannel() {
  // Channels are Android's; an iPhone rings with the sound its alert names.
  if (platform !== "android") return;
  await Notifications.deleteNotificationChannelAsync(OLD_RING_CHANNEL).catch(() => undefined);
  await Notifications.setNotificationChannelAsync(RING_CHANNEL, {
    name: "Calls while the app is closed",
    enableVibrate: true,
    importance: Notifications.AndroidImportance.MAX,
    sound: RING_SOUND,
    vibrationPattern: [0, 900, 700, 900, 700, 900, 700, 900],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    audioAttributes: { usage: Notifications.AndroidAudioUsage.NOTIFICATION_RINGTONE, contentType: Notifications.AndroidAudioContentType.SONIFICATION },
  });
}

let savedAt = 0;
let saving: Promise<void> | null = null;

async function save(token: string, again = false) {
  const calling = await callingAddress();
  // A calling address that arrived or changed is a reason to save, like a new push address.
  if (calling === savedCalling && !saveDue(token, saved, savedAt, Date.now(), again)) return;
  if (saving) return saving;
  saving = (async () => {
    try {
      const answer = await registerPushDevice(platform === "android" ? { token, platform, ringChannel: RING_CHANNEL } : { token, platform, ...(calling ? { voipToken: calling } : {}) });
      // Not kept (an iPhone before the Apple key is in place): it is offered again when the app next comes to the front.
      if (!answer.ok) return;
      saved = token;
      savedCalling = calling;
      savedAt = Date.now();
    } finally {
      saving = null;
    }
  })();
  return saving;
}

/**
 * Gives this phone's push address to the signed-in person, so a call or message reaches it while the app is
 * closed. Quietly does nothing where push is not available (the preview, or a build without the Firebase file
 * or Apple's push permission).
 * `again` says it once more when the app comes back to the front: the server forgets an address Firebase
 * refuses, and a forgotten phone makes its owner look offline to callers until the address is saved again.
 */
export async function registerThisPhone(again = false): Promise<void> {
  if (!supported) return;
  try {
    await ringChannel();
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data === "string") await save(data, again);
  } catch (failure) {
    console.warn("push:", failure);
  }
}

/** Firebase and Apple replace a phone's address from time to time; the new one is saved as it arrives. */
export function watchPushAddress(): () => void {
  if (!supported) return () => undefined;
  const sub = Notifications.addPushTokenListener((token) => {
    if (typeof token.data === "string") save(token.data).catch((failure) => console.warn("push:", failure));
  });
  // An iPhone's calling address comes a moment after the app starts.
  const stopCalling = watchCallingAddress(() => void registerThisPhone());
  return () => {
    sub.remove();
    stopCalling();
  };
}

/** On sign-out, while the session still stands: this phone stops ringing for the person leaving. */
export async function forgetThisPhone(): Promise<void> {
  const token = saved;
  if (!token) return;
  saved = null;
  savedCalling = null;
  savedAt = 0;
  await forgetPushDevice({ token }).catch(() => undefined);
}
