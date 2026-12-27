// Rules shared by the phone's Messages and Calls and their tests. The website's chat and calls save the same
// rows, so the words written into a conversation here match the website's exactly.

export const MESSAGE_MAX = 2000;
/** A ringing call older than this is no longer offered to the person being called. */
export const RING_WINDOW_MS = 60_000;
/** How long the caller lets it ring before the call counts as missed, as on the website. */
export const RING_TIMEOUT_MS = 30_000;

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

/** The words a message shows as in a list or beside its attachment. */
export function messageText(type: string, content: string, fileName?: string | null, mime?: string | null): string {
  if (type === "image") return "Photo";
  if (type === "file" && isAudioType(mime ?? "")) return "Voice message";
  if (type === "file") return fileName?.trim() || "Document";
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
  call_type?: string | null;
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
  const kind = row.call_type === "video" ? "Video call" : "Voice call";
  return { label: seconds ? `${kind}, ${clock(seconds)}` : kind, missed: false };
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

/**
 * A call still saved as ringing long after it started was never closed (the caller lost the connection or closed
 * the app or the page): it is over for the person being rung, who must not ring on.
 */
export function ringIsStale(row: { status: string; started_at: string }, now: Date = new Date()): boolean {
  return row.status === "ringing" && now.getTime() - new Date(row.started_at).getTime() > RING_WINDOW_MS;
}

/** Whether the person called should be told the caller gave up: only a call that ended without an answer or a decline. */
export function callerGaveUp(row: { status: string; answered_at: string | null; ended_at: string | null }, now: Date = new Date()): boolean {
  if (row.answered_at || !row.ended_at) return false;
  if (row.status !== "ended" && row.status !== "missed") return false;
  // An old call is never announced again.
  return now.getTime() - new Date(row.ended_at).getTime() < 2 * 60_000;
}

/** What the caller's conversation should record for a call that is over. */
export function callLogOutcome(row: CallRowFacts): CallOutcome {
  if (row.status === "declined") return "declined";
  if (row.status === "missed" || !row.answered_at) return "missed";
  return "ended";
}

// ---- Attachments ----

/** The largest photo or document a chat accepts from the phone. */
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
// The kinds the website's chat accepts: pictures, PDF, Word and plain text.
const DOCUMENT_TYPES = new Set(["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"]);
const DOCUMENT_ENDINGS = /\.(pdf|doc|docx|txt)$/i;

export const isImageType = (mime: string) => mime.toLowerCase().startsWith("image/");
/** A voice note: the website saves its own as a file with a sound type, and the phone does the same. */
export const isAudioType = (mime: string) => mime.toLowerCase().startsWith("audio/");
/** The longest voice note the phone records. */
export const VOICE_MAX_SECONDS = 300;

/** What stops a file from being attached, or null. */
export function attachmentProblem(file: { name: string; mime: string; bytes: number }): string | null {
  if (!file.name.trim()) return "This file has no name.";
  if (!(file.bytes > 0)) return "This file is empty.";
  if (file.bytes > ATTACHMENT_MAX_BYTES) return "This file is larger than 10 MB. Choose a smaller one.";
  const mime = file.mime.toLowerCase();
  if (isImageType(mime) || isAudioType(mime) || DOCUMENT_TYPES.has(mime) || (!mime && DOCUMENT_ENDINGS.test(file.name)) || (mime === "application/octet-stream" && DOCUMENT_ENDINGS.test(file.name))) return null;
  return "Only photos, PDF, Word and text files can be attached.";
}

/** Where an uploaded file is kept, inside the sender's own folder; the same naming the website uses. */
export function attachmentPath(userId: string, name: string, now: number): string {
  const ending = (name.split(".").pop() ?? "").replace(/[^0-9A-Za-z]/g, "").slice(0, 8).toLowerCase() || "bin";
  return `${userId}/${now}.${ending}`;
}

/** The stored file behind an attachment message, read from the link the message was saved with; null when it is not one of ours. */
export function attachmentPathOf(content: string): string | null {
  const found = /\/object\/(?:sign|public|authenticated)\/chat-attachments\/([^?#]+)/.exec(content);
  if (!found?.[1]) return null;
  try {
    const path = decodeURIComponent(found[1]);
    return path.includes("..") ? null : path;
  } catch {
    return null;
  }
}

// ---- Last seen ----

const ONLINE_FOR_MS = 120_000;

/** The line under a colleague's name: online now, or when they were last seen, in Uganda time. */
export function lastSeenLabel(status: string | null | undefined, lastSeen: string | null | undefined, now: Date = new Date()): { online: boolean; label: string } {
  const seen = lastSeen ? Date.parse(lastSeen) : Number.NaN;
  if (!Number.isFinite(seen)) return { online: false, label: "last seen a while ago" };
  if (status !== "offline" && now.getTime() - seen < ONLINE_FOR_MS) return { online: true, label: "online" };
  const zone = "Africa/Kampala";
  const day = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: zone });
  const at = new Date(seen);
  const time = at.toLocaleTimeString("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" });
  if (day(at) === day(now)) return { online: false, label: `last seen today at ${time}` };
  if (day(at) === day(new Date(now.getTime() - 86_400_000))) return { online: false, label: `last seen yesterday at ${time}` };
  return { online: false, label: `last seen ${at.toLocaleDateString("en-GB", { timeZone: zone, day: "numeric", month: "short", year: "numeric" })}` };
}

/**
 * Signed in on a phone that can still be rung but not using the system right now: that is away, not offline.
 * Someone online stays online; someone with no such phone keeps their last-seen line.
 */
export function withAway(seen: { online: boolean; label: string }, canRingPhone: boolean): { online: boolean; label: string } {
  return !seen.online && canRingPhone ? { online: false, label: "away" } : seen;
}

// ---- Group calls ----

/** The most people in one group call, the caller included; the website's own limit. */
export const GROUP_CALL_LIMIT = 8;
/** A group call nobody has joined for this long is no longer offered. */
export const GROUP_RING_WINDOW_MS = 60_000;

/** What stops a group call from starting, or null. `others` are the people invited, without the caller. */
export function groupCallProblem(me: string, others: string[]): string | null {
  const unique = new Set(others.filter((id) => id !== me));
  if (unique.size === 0) return "Choose at least one colleague to call.";
  if (unique.size + 1 > GROUP_CALL_LIMIT) return `A group call can have at most ${GROUP_CALL_LIMIT} people.`;
  return null;
}

// ---- Reaching a colleague ----

/** Whether a colleague can be rung right now: using the system, signed in on a phone that rings while closed, or neither. */
export type CallReach = "online" | "phone" | "offline";
export const asCallReach = (value: unknown): CallReach | null => (value === "online" || value === "phone" || value === "offline" ? value : null);

/** What the caller is told instead of a ring that nobody could hear. */
export function offlineCallWords(name: string): string {
  return `${name.trim() || "This colleague"} is offline: not signed in on any phone or computer right now, so the call cannot ring. They will see that you tried to call.`;
}

// ---- Replies, reactions and deleting ----

/** The reactions a message can be given; one per person per message. */
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;
export const isReaction = (emoji: string) => (REACTIONS as readonly string[]).includes(emoji);

/** Reactions on one message as the phone shows them: each emoji once, with how many chose it and whether I did. */
export function reactionSummary(rows: { user_id: string; emoji: string }[], me: string): { emoji: string; count: number; mine: boolean }[] {
  const found = new Map<string, { emoji: string; count: number; mine: boolean }>();
  for (const row of rows) {
    const entry = found.get(row.emoji) ?? { emoji: row.emoji, count: 0, mine: false };
    entry.count += 1;
    if (row.user_id === me) entry.mine = true;
    found.set(row.emoji, entry);
  }
  return [...found.values()].sort((a, b) => b.count - a.count);
}

/** What stops a message from being deleted, or null. Anyone removes a message from their own view; only its sender removes it for everyone. */
export function deleteProblem(message: { sender_id: string | null; systemLine: boolean }, me: string, scope: "me" | "everyone"): string | null {
  if (scope === "me") return null;
  if (message.systemLine) return "A call line cannot be deleted for everyone.";
  if (message.sender_id !== me) return "Only the person who sent a message can delete it for everyone.";
  return null;
}

// ---- Reporting and blocking ----

export const REPORT_REASONS = ["abusive", "harassment", "inappropriate", "spam", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  abusive: "Abusive or insulting",
  harassment: "Harassment or threats",
  inappropriate: "Inappropriate content",
  spam: "Spam or scam",
  other: "Something else",
};

/** Why a message cannot be reported: only what someone else wrote can be. Null when it can. */
export function reportProblem(message: { sender_id: string | null; systemLine: boolean }, me: string): string | null {
  if (message.systemLine) return "A call line cannot be reported.";
  if (message.sender_id === me) return "You cannot report your own message.";
  return null;
}

/** The short line quoted above a reply. */
export function replyPreview(type: string, content: string, fileName?: string | null, mime?: string | null): string {
  return messageText(type, content, fileName, mime).replace(/\s+/g, " ").trim().slice(0, 120);
}

// ---- Clearing a chat ----

/** A cleared chat hides, for the person who cleared it only, every message saved up to that moment; later ones show. */
export function afterClear(createdAt: string, clearedAt: string | null | undefined): boolean {
  if (!clearedAt) return true;
  const cleared = Date.parse(clearedAt);
  return !Number.isFinite(cleared) || Date.parse(createdAt) > cleared;
}

/** The pattern a chat search looks for: the typed words anywhere in a message, with the pattern signs taken literally. */
export function searchPattern(text: string): string {
  return `%${text.trim().replace(/[\\%_]/g, (sign) => `\\${sign}`)}%`;
}

// ---- Call texts ----

export type CallTextKind = "incoming" | "missed";

/**
 * The text a call sends the moment it is placed. Someone using the system sees the call ring there, so no text;
 * someone away from the app is told a call is coming in; someone signed in nowhere cannot be rung, so they are
 * told they missed one. One text per call at most.
 */
export function callTextOnPlace(reach: CallReach | null): CallTextKind | null {
  return reach === "phone" ? "incoming" : reach === "offline" ? "missed" : null;
}

/**
 * The text a call sends when it ends unanswered: a missed-call text, unless the person was away when it rang and
 * so already has the incoming-call text for this same call. A call they declined themselves sends nothing.
 */
export function callTextOnMiss(row: { answered_at: string | null; status: string }, reachNow: CallReach | null): CallTextKind | null {
  if (row.answered_at || row.status === "declined") return null;
  return reachNow === "online" ? "missed" : null;
}

/** The words of a call text. They never name the service that carries the text. */
export function callTextWords(kind: CallTextKind, caller: string): string {
  const name = caller.trim() || "a colleague";
  return kind === "incoming"
    ? `Great Agro: You have an incoming call from ${name} on the app. Open the app to answer.`
    : `Great Agro: You missed a call from ${name} on the app. Open the app to call back.`;
}
