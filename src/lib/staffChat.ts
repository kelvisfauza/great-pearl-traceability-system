// Rules shared by the phone's Messages and Calls and their tests. The website's chat and calls save the same
// rows, so the words written into a conversation here match the website's exactly.

export const MESSAGE_MAX = 2000;
/** A ringing call older than this is no longer offered to the person being called. */
export const RING_WINDOW_MS = 60_000;
/** How long the caller lets it ring before the call counts as missed, as on the website. */
export const RING_TIMEOUT_MS = 20_000;

export type CallOutcome = "missed" | "declined" | "ended";
const FINAL = new Set(["ended", "declined", "missed"]);
export const callIsOver = (status: string) => FINAL.has(status);

/** What stops a message from being sent, or null. */
export function messageProblem(text: string): string | null {
  const clean = text.trim();
  if (!clean) return "Write a message first.";
  if (clean.length > MESSAGE_MAX) return `A message can be at most ${MESSAGE_MAX.toLocaleString("en-US")} characters.`;
  return null;
}

/** The words a message shows as on the phone; attachments stay on the website. */
export function messageText(type: string, content: string): string {
  if (type === "image") return "Photo (open it on the website)";
  if (type === "file") return "File (open it on the website)";
  if (type === "call_recording") return "Call recording (listen on the website)";
  return content;
}

/** A conversation's name: the group's name, or the other person in a private chat. */
export function conversationTitle(type: string, name: string | null, others: string[]): string {
  if (type === "group") return name?.trim() || "Group chat";
  return others[0]?.trim() || "Colleague";
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** The line a finished call leaves in the two people's conversation; the same words the website writes. */
export function callLogLabel(callType: string, outcome: CallOutcome, seconds: number | null): string {
  const kind = callType === "video" ? "Video" : "Voice";
  if (outcome === "missed") return `📞 Missed ${callType === "video" ? "video" : "audio"} call`;
  if (outcome === "declined") return `📞 ${kind} call declined`;
  return `📞 ${kind} call${seconds ? ` · ${clock(seconds)}` : ""}`;
}

export interface CallRowFacts {
  caller_id: string;
  callee_id: string;
  status: string;
  answered_at: string | null;
  ended_at: string | null;
}

/** Seconds the two people talked, or null when the call was never answered. */
export function callSeconds(row: Pick<CallRowFacts, "answered_at" | "ended_at">): number | null {
  if (!row.answered_at || !row.ended_at) return null;
  const seconds = Math.floor((Date.parse(row.ended_at) - Date.parse(row.answered_at)) / 1000);
  return seconds > 0 ? seconds : null;
}

/** How a call reads in the caller's or the called person's list of calls. */
export function callStateLabel(row: CallRowFacts, me: string): { label: string; missed: boolean } {
  const outgoing = row.caller_id === me;
  const seconds = callSeconds(row);
  if (row.status === "ringing") return { label: "Ringing", missed: false };
  if (row.status === "active") return { label: "In progress", missed: false };
  if (row.status === "declined") return { label: outgoing ? "Declined" : "You declined", missed: false };
  if (row.status === "missed" || !row.answered_at) return outgoing ? { label: "No answer", missed: false } : { label: "Missed call", missed: true };
  return { label: seconds ? `Voice call, ${clock(seconds)}` : "Voice call", missed: false };
}

/**
 * Whether this person may close a call this way. Only the person called can decline, only the caller can
 * report it missed, and a call that is already over is left exactly as it was saved.
 */
export function callFinish(row: CallRowFacts, me: string, wanted: CallOutcome): { change: CallOutcome | null } | { problem: string } {
  const caller = row.caller_id === me;
  if (!caller && row.callee_id !== me) return { problem: "This call is not yours." };
  if (callIsOver(row.status)) return { change: null };
  if (wanted === "declined") {
    if (caller) return { problem: "Only the person being called can decline." };
    return { change: row.status === "ringing" ? "declined" : "ended" };
  }
  if (wanted === "missed") {
    if (!caller) return { problem: "Only the caller can report an unanswered call." };
    return { change: row.status === "ringing" ? "missed" : "ended" };
  }
  // The person called cannot end a call they have not answered; that is a decline.
  if (!caller && row.status === "ringing") return { change: "declined" };
  return { change: "ended" };
}

/** What the caller's conversation should record for a call that is over. */
export function callLogOutcome(row: CallRowFacts): CallOutcome {
  if (row.status === "declined") return "declined";
  if (row.status === "missed" || !row.answered_at) return "missed";
  return "ended";
}
