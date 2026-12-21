import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { forgetPushDevice, registerPushDevice } from "@/lib/api.gen";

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

async function save(token: string) {
  if (!token || token === saved) return;
  await registerPushDevice({ token, platform: "android", ringChannel: RING_CHANNEL });
  saved = token;
}

/**
 * Gives this phone's push address to the signed-in person, so a call or message reaches it while the app is
 * closed. Quietly does nothing where push is not available (the preview, or a build without the Firebase file).
 */
export async function registerThisPhone(): Promise<void> {
  if (!supported) return;
  try {
    await ringChannel();
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data === "string") await save(data);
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
  await forgetPushDevice({ token }).catch(() => undefined);
}
