// Approvals and releases of money are finished on the approver's phone (Fauza, 22 Dec 2026: phone only).
// The website's approve button sends the request to the phone and waits; it only carries on by itself for a
// kind of request the phone cannot decide, so nothing is left with no way to be approved.

export type PromptState = "sent" | "open_app" | "website";

/** The request as the phone knows it: the first wanted handle the phone lists and can approve. */
export function pickPromptRef(wanted: readonly string[], phoneList: readonly { ref: string; canApprove: boolean }[]): string | null {
  for (const ref of wanted) if (phoneList.some((item) => item.ref === ref && item.canApprove)) return ref;
  return null;
}

/** Where the approval is finished: on the phone whenever the phone can decide it, with or without an alert reaching it. */
export function promptState(ref: string | null, phones: number): PromptState {
  if (!ref) return "website";
  return phones > 0 ? "sent" : "open_app";
}

export function promptWords(state: PromptState): string {
  if (state === "sent") return "Sent to your phone. Open the Great Agro Coffee app there to finish this approval.";
  if (state === "open_app") return "Approvals are finished in the Great Agro Coffee app. Sign in on your phone and open Approvals to finish this one.";
  return "";
}

const HANDLE = /^(request|payout|deletion|loan|price):[0-9a-f-]{36}$/i;
export function isPromptRef(ref: string): boolean {
  return HANDLE.test(ref);
}
