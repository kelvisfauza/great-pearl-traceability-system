/**
 * What the iPhone's own call screen tells the app (modules/staff-call-kit): a call it is ringing for, what the
 * person pressed on it, and when the phone hands the call its sound.
 */
export type CallScreenAction =
  | { type: "incoming"; callId: string; name: string; video: boolean; group: boolean }
  | { type: "answer"; callId: string; group: boolean }
  /** Turned away while it rang. */
  | { type: "decline"; callId: string; group: boolean }
  /** Hung up after it was answered. */
  | { type: "end"; callId: string; group: boolean }
  | { type: "mute"; callId: string; muted: boolean }
  | { type: "audio"; on: boolean };

/** How long the app waits for the phone's own call screen before it rings by itself. */
export const OWN_RING_AFTER_MS = 2500;
/** How long an answered call waits for the phone to hand over its sound before carrying on regardless. */
export const AUDIO_WAIT_MS = 2500;

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** Reads one thing the call screen said; anything it does not recognise is left out rather than guessed. */
export function readAction(value: unknown): CallScreenAction | null {
  if (!value || typeof value !== "object") return null;
  const said = value as Record<string, unknown>;
  const type = said["type"];
  if (type === "audio") return { type, on: said["on"] === true };
  const callId = text(said["callId"]);
  if (!callId) return null;
  const group = said["group"] === true;
  if (type === "incoming") return { type, callId, name: text(said["name"]) || "A colleague", video: said["video"] === true, group };
  if (type === "answer" || type === "decline" || type === "end") return { type, callId, group };
  if (type === "mute") return { type, callId, muted: said["muted"] === true };
  return null;
}

/** What the call screen said before the app's code was running, oldest first. */
export function readWaiting(json: string | null | undefined): CallScreenAction[] {
  if (!json) return [];
  try {
    const list: unknown = JSON.parse(json);
    return Array.isArray(list) ? list.map(readAction).filter((action): action is CallScreenAction => action !== null) : [];
  } catch {
    return [];
  }
}

/**
 * Who rings for a call that has just been seen: the phone's own call screen when it already shows the call,
 * the app after a short wait when this phone has a calling address (the call screen is on its way), and the
 * app at once everywhere else.
 */
export function whoRings(shownByPhone: boolean, hasCallingAddress: boolean): "phone" | "app-later" | "app" {
  if (shownByPhone) return "phone";
  return hasCallingAddress ? "app-later" : "app";
}
