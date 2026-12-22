// The messages two devices exchange to connect a voice call, in the shapes the website's calls send and accept,
// so a phone and a browser can call each other. Pure: no phone or browser API is used here.

export interface SessionDescription {
  type: "offer" | "answer";
  sdp: string;
}

export interface IceCandidate {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
}

type Payload = Record<string, unknown> | null | undefined;
const object = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" ? (value as Record<string, unknown>) : null);

/** Reads an offer or answer however the other device wrapped it; null when there is none. */
export function readDescription(payload: Payload, fallback: "offer" | "answer"): SessionDescription | null {
  const raw = payload?.["sdp"] ?? payload?.["description"] ?? payload?.["sessionDescription"] ?? payload?.["offer"] ?? payload?.["answer"];
  if (!raw) return null;
  if (typeof raw === "string") return { type: fallback, sdp: raw };
  const value = object(raw);
  if (typeof value?.["sdp"] !== "string") return null;
  const type = value["type"] === "offer" || value["type"] === "answer" ? value["type"] : fallback;
  return { type, sdp: value["sdp"] };
}

/** Reads a network candidate however the other device wrapped it; null when there is none. */
export function readCandidate(payload: Payload): IceCandidate | null {
  const raw = payload?.["candidate"] ?? payload?.["iceCandidate"] ?? payload?.["ice_candidate"];
  const mid = (value: unknown) => (typeof value === "string" ? value : null);
  const line = (value: unknown) => (typeof value === "number" ? value : null);
  const nested = object(raw);
  if (nested && typeof nested["candidate"] === "string") {
    return {
      candidate: nested["candidate"],
      sdpMid: mid(nested["sdpMid"] ?? payload?.["sdpMid"] ?? payload?.["sdp_mid"]),
      sdpMLineIndex: line(nested["sdpMLineIndex"] ?? payload?.["sdpMLineIndex"] ?? payload?.["sdp_m_line_index"]),
    };
  }
  const text = typeof raw === "string" ? raw : (payload?.["candidateText"] ?? payload?.["candidate_text"]);
  if (typeof text !== "string" || !text.trim()) return null;
  return { candidate: text, sdpMid: mid(payload?.["sdpMid"] ?? payload?.["sdp_mid"]), sdpMLineIndex: line(payload?.["sdpMLineIndex"] ?? payload?.["sdp_m_line_index"]) };
}

/** What is sent for one step of connecting, with the sender and receiver named as the website names them. */
export function signalPayload(event: string, body: { description?: SessionDescription; candidate?: IceCandidate }, me: string, peer: string): Record<string, unknown> {
  const next: Record<string, unknown> = { signalType: event, signal_type: event, from: me, senderId: me, sender_id: me, to: peer, targetId: peer, target_id: peer };
  if (body.description) {
    next["sdp"] = body.description;
    next["description"] = body.description;
    next[event === "answer" ? "answer" : "offer"] = body.description;
  }
  if (body.candidate) {
    next["candidate"] = body.candidate;
    next["candidateText"] = body.candidate.candidate;
    next["sdpMid"] = body.candidate.sdpMid;
    next["sdpMLineIndex"] = body.candidate.sdpMLineIndex;
  }
  return next;
}

/** How long a colleague's phone rings before the call hangs up by itself as unanswered. */
export const RING_FOR_MS = 30_000;

export type CallPhase = "calling" | "ringing" | "connecting" | "talking";

/** The words under the name: Calling while the call is sent, Ringing once it has gone through, then Connecting. */
export function callLine(phase: CallPhase, video: boolean): string | null {
  if (phase === "calling") return video ? "Video calling" : "Calling";
  if (phase === "ringing") return "Ringing";
  return phase === "connecting" ? "Connecting" : null;
}

/** The caller hears the ringing tone only while waiting for an answer. */
export const ringsBack = (phase: CallPhase, outgoing: boolean) => outgoing && (phase === "calling" || phase === "ringing");

/** A call's length as m:ss. */
export function callClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** The time beside a conversation or a call: the hour today, otherwise the day. */
export function chatTime(iso: string, now: Date = new Date()): string {
  const zone = "Africa/Kampala";
  const day = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: zone });
  const at = new Date(iso);
  if (day(at) === day(now)) return at.toLocaleTimeString("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" });
  if (day(at) === day(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return at.toLocaleDateString("en-GB", { timeZone: zone, day: "numeric", month: "short" });
}

/** The alert for unread messages: said when first seen and whenever the number rises, never for the same number. */
export function unreadAlert(seen: number | null, unread: number): string | null {
  if (unread <= 0 || (seen !== null && unread <= seen)) return null;
  return unread === 1 ? "You have 1 unread message" : `You have ${unread} unread messages`;
}

/** What the caller is told when nobody picked up. A phone rung while its app was closed may never have got the ring. */
export function noAnswerLine(name: string, reach: string | null | undefined): string {
  if (reach === "phone") return `${name} did not answer. Their phone may be off or without internet. Please try again later.`;
  return `${name} did not answer. Please try again later.`;
}
