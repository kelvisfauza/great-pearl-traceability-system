import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { sendChatMessage } from "@/lib/api.gen";
import { rememberReply, replyWords } from "@/lib/reply-rules";

/**
 * Sends what a person typed on a message alert, without opening the app. The same answer can reach this from
 * the running app and from the closed-app task (lib/reply-task.ts), and again when the app next starts, so each
 * answer is remembered on the phone and sent once. A reply that cannot be sent is never lost quietly: the person
 * is told to open the conversation.
 */
const SENT_KEY = "alert-replies-sent";
const sending = new Set<string>();

async function claim(key: string): Promise<boolean> {
  if (sending.has(key)) return false;
  sending.add(key);
  const saved = await AsyncStorage.getItem(SENT_KEY).catch(() => null);
  let sent: string[] = [];
  try {
    const parsed: unknown = saved ? JSON.parse(saved) : [];
    if (Array.isArray(parsed)) sent = parsed.filter((item): item is string => typeof item === "string");
  } catch {
    sent = [];
  }
  const next = rememberReply(sent, key);
  if (!next) return false;
  await AsyncStorage.setItem(SENT_KEY, JSON.stringify(next)).catch(() => undefined);
  return true;
}

async function clearAlert(conversationId: string) {
  const shown = await Notifications.getPresentedNotificationsAsync().catch(() => []);
  for (const alert of shown) {
    const data = alert.request.content.data as Record<string, unknown> | null;
    if (data?.["conversationId"] === conversationId) await Notifications.dismissNotificationAsync(alert.request.identifier).catch(() => undefined);
  }
}

export async function sendAlertReply(key: string, conversationId: string, text: string): Promise<void> {
  if (Platform.OS === "web") return;
  const words = replyWords(text);
  if (!words || !(await claim(key))) return;
  let problem: string | null = null;
  try {
    const answer = await sendChatMessage({ id: conversationId, text: words });
    if (!answer.ok) problem = answer.message;
  } catch {
    problem = "Your reply could not be sent.";
  }
  // Android keeps the alert spinning until it is taken down or replaced.
  await clearAlert(conversationId);
  if (!problem) return;
  await Notifications.scheduleNotificationAsync({
    content: { title: "Reply not sent", body: `${problem} Open the conversation to send it again.`, data: { type: "message", conversationId, lov: { kind: "message", id: conversationId } } },
    trigger: Platform.OS === "android" ? { channelId: "message" } : null,
  }).catch(() => undefined);
}
