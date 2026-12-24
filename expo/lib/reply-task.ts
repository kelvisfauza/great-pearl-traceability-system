import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import { sendAlertReply } from "@/lib/chat-reply";

/**
 * The closed-app half of Reply on a message alert: Android starts this task, with no screen, when a button on an
 * alert is pressed while the app is not in front. It is defined before the app's screens load (index.ts).
 * Only a Reply with words on a message alert does anything here; every other alert passes through untouched.
 */
const TASK = "alert-reply";

type Answered = {
  actionIdentifier?: unknown;
  userText?: unknown;
  notification?: { date?: unknown; request?: { identifier?: unknown; content?: { data?: Record<string, unknown> | null } } };
};

if (Platform.OS === "android") {
  TaskManager.defineTask(TASK, async ({ data }) => {
    const answered = (data ?? {}) as Answered;
    if (answered.actionIdentifier !== "reply" || typeof answered.userText !== "string") return;
    const request = answered.notification?.request;
    const about = request?.content?.data;
    const chat = about?.["conversationId"];
    if (about?.["type"] !== "message" || typeof chat !== "string") return;
    // The same key the running app makes for this answer (lib/os/notifications.ts), so it is sent once.
    const key = `${String(request?.identifier)}|${String(answered.notification?.date)}|reply`;
    await sendAlertReply(key, chat, answered.userText);
  });
}

let listening = false;

/** Asks Android to run the task for alerts answered while the app is closed. Once per run; harmless to repeat. */
export function listenForReplies(): void {
  if (Platform.OS !== "android" || listening) return;
  listening = true;
  Notifications.registerTaskAsync(TASK).catch((failure) => {
    listening = false;
    console.warn("reply task:", failure);
  });
}
