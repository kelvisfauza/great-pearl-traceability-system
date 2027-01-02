// Where the cash for a cash payout came from. Sometimes it is drawn from the bank, sometimes it is separate
// office cash, so it is asked per payout and never assumed. Pure: no network or database.
export type CashSource = "bank" | "office";

/** The answer Finance gave, or null when none was given (an older screen) or the payout is not cash. */
export function cashSourceOf(provider: string, raw: unknown): CashSource | null {
  if (provider !== "cash") return null;
  return raw === "bank" || raw === "office" ? raw : null;
}

/** Why the answer cannot be accepted, or null. No answer at all is allowed: it is then recorded afterwards in Treasury. */
export function cashSourceProblem(provider: string, raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === "") return null;
  if (provider !== "cash") return "A cash source only applies to a cash payment.";
  return raw === "bank" || raw === "office" ? null : "Choose bank money or office cash.";
}

export const cashSourceWords = (source: CashSource) => (source === "bank" ? "bank money" : "office cash");
