/** What a closed phone is told: a colleague is calling, or a colleague wrote. Never the words of a message. */
export type PushNote =
  | { kind: "call"; callId: string; from: string; video: boolean; group: boolean }
  | { kind: "message"; conversationId: string; from: string };

/** The phone's ringing channel and its ordinary message channel; the phone app creates both under these names. */
export const RING_CHANNEL = "ring";
export const MESSAGE_CHANNEL = "message";
/** A ring that arrives after the call stopped ringing is worse than none. */
export const CALL_PUSH_TTL = "45s";
export const MESSAGE_PUSH_TTL = "86400s";

export function pushWords(note: PushNote): { title: string; body: string } {
  const from = note.from.trim() || "A colleague";
  if (note.kind === "message") return { title: from, body: "Sent you a message. Open the app to read it." };
  if (note.group) return { title: "Group call", body: `${from} is calling you${note.video ? " on video" : ""}.` };
  return { title: from, body: note.video ? "Incoming video call" : "Incoming voice call" };
}

/** The buttons on a ringing call; the phone app registers them under this name. */
export const CALL_CATEGORY = "call";

/**
 * The request Firebase takes for one phone. Data values are text only.
 *
 * A call goes as data alone, in the shape the phone app's notification service reads (title, message, channelId,
 * categoryId, and `body` holding what the app gets back): only then does Android show Answer and Decline on it,
 * also when the app is closed. A message goes as an ordinary notification.
 */
export function pushMessage(token: string, note: PushNote) {
  if (note.kind === "call") {
    const words = pushWords(note);
    return {
      message: {
        token,
        data: {
          title: words.title,
          message: words.body,
          channelId: RING_CHANNEL,
          categoryId: CALL_CATEGORY,
          // One alert per call: a second ring replaces the first instead of stacking.
          tag: `call-${note.callId}`,
          body: JSON.stringify({ type: "call", callId: note.callId, name: note.from, video: note.video, group: note.group, lov: { kind: CALL_CATEGORY, id: note.callId } }),
        },
        android: { priority: "HIGH", ttl: CALL_PUSH_TTL },
      },
    };
  }
  return {
    message: {
      token,
      notification: pushWords(note),
      data: { type: "message", conversationId: note.conversationId },
      android: {
        priority: "HIGH",
        ttl: MESSAGE_PUSH_TTL,
        notification: { channel_id: MESSAGE_CHANNEL, tag: `chat-${note.conversationId}` },
      },
    },
  };
}

/** Firebase's answer for a phone that uninstalled the app or was given a new address: forget it, never retry. */
export function tokenIsStale(status: number, body: string): boolean {
  if (status === 404) return true;
  return status === 400 && /UNREGISTERED|INVALID_ARGUMENT|registration token/i.test(body);
}
