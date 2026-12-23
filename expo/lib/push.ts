import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { forgetPushDevice, registerPushDevice } from "@/lib/api.gen";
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

// Ringing through Firebase is set up for Android; iPhones need Apple's own push key first.
const supported = Platform.OS === "android";
let saved: string | null = null;

async function ringChannel() {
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
  if (!saveDue(token, saved, savedAt, Date.now(), again)) return;
  if (saving) return saving;
  saving = (async () => {
    try {
      await registerPushDevice({ token, platform: "android", ringChannel: RING_CHANNEL });
      saved = token;
      savedAt = Date.now();
    } finally {
      saving = null;
    }
  })();
  return saving;
}

/**
 * Gives this phone's push address to the signed-in person, so a call or message reaches it while the app is
 * closed. Quietly does nothing where push is not available (the preview, or a build without the Firebase file).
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

/** Firebase replaces a phone's address from time to time; the new one is saved as it arrives. */
export function watchPushAddress(): () => void {
  if (!supported) return () => undefined;
  const sub = Notifications.addPushTokenListener((token) => {
    if (typeof token.data === "string") save(token.data).catch((failure) => console.warn("push:", failure));
  });
  return () => sub.remove();
}

/** On sign-out, while the session still stands: this phone stops ringing for the person leaving. */
export async function forgetThisPhone(): Promise<void> {
  const token = saved;
  if (!token) return;
  saved = null;
  savedAt = 0;
  await forgetPushDevice({ token }).catch(() => undefined);
}
