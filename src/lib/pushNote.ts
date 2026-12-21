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

/** The request Firebase takes for one phone. Data values are text only. */
export function pushMessage(token: string, note: PushNote) {
  const call = note.kind === "call";
  const data: Record<string, string> = call
    ? { type: "call", callId: note.callId, video: String(note.video), group: String(note.group) }
    : { type: "message", conversationId: note.conversationId };
  return {
    message: {
      token,
      notification: pushWords(note),
      data,
      android: {
        priority: "HIGH",
        ttl: call ? CALL_PUSH_TTL : MESSAGE_PUSH_TTL,
        notification: {
          channel_id: call ? RING_CHANNEL : MESSAGE_CHANNEL,
          // One alert per call or conversation: a second ring replaces the first instead of stacking.
          tag: call ? `call-${note.callId}` : `chat-${note.conversationId}`,
          ...(call ? { sound: "ring", visibility: "PUBLIC" } : {}),
        },
      },
    },
  };
}

/** Firebase's answer for a phone that uninstalled the app or was given a new address: forget it, never retry. */
export function tokenIsStale(status: number, body: string): boolean {
  if (status === 404) return true;
  return status === 400 && /UNREGISTERED|INVALID_ARGUMENT|registration token/i.test(body);
}
