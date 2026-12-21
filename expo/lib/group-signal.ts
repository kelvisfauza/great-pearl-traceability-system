// The steps devices in a group call exchange, in the shapes the website's group calls send and accept, so
// phones and browsers can share one call. Pure: no phone or browser API is used here.

/** When two devices meet, the one with the smaller id makes the offer, so both never offer at once. */
export const offers = (me: string, peer: string) => me < peer;

export interface GroupSdp {
  type: "offer" | "answer";
  sdp: string;
}

type Payload = Record<string, unknown> | null | undefined;
const text = (value: unknown) => (typeof value === "string" && value ? value : null);

export const sender = (payload: Payload) => text(payload?.["from"]);
/** True when a step was sent to this device (or to everyone). */
export const forMe = (payload: Payload, me: string) => payload?.["to"] === undefined || payload["to"] === me;

export function readGroupSdp(payload: Payload, fallback: "offer" | "answer"): GroupSdp | null {
  const raw = payload?.["sdp"];
  if (typeof raw === "string") return { type: fallback, sdp: raw };
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  if (typeof value["sdp"] !== "string") return null;
  return { type: value["type"] === "offer" || value["type"] === "answer" ? value["type"] : fallback, sdp: value["sdp"] };
}

export function readGroupCandidate(payload: Payload): { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null } | null {
  const raw = payload?.["candidate"];
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  if (typeof value["candidate"] !== "string" || !value["candidate"]) return null;
  return { candidate: value["candidate"], sdpMid: typeof value["sdpMid"] === "string" ? value["sdpMid"] : null, sdpMLineIndex: typeof value["sdpMLineIndex"] === "number" ? value["sdpMLineIndex"] : null };
}
