// Pure rules for the midnight treasury reconciliation. No network or database here.

export type ProviderCheck = {
  /** What the payment company said about this exact attempt. */
  outcome: "failed" | "successful" | "unknown";
  /** True only when the answer names the same reference (and amount, where given). */
  matches: boolean;
  note?: string;
};

export type FailedWithdrawal = {
  provider: string | null;
  reference: string | null;
  walletReference: string | null;
  debitHeld: boolean;
  partPaid: boolean;
};

export type Decision =
  | { action: "none"; reason: string }
  | { action: "return"; reason: string }
  | { action: "review"; reason: string };

/**
 * A withdrawal marked failed whose wallet debit is still held.
 * Money goes back only on the payment company's own matching "failed" answer.
 */
export function decideFailedWithdrawal(w: FailedWithdrawal, check: ProviderCheck | null): Decision {
  if (!w.debitHeld) return { action: "none", reason: "Already returned" };
  if (w.partPaid) return { action: "review", reason: "Part of this withdrawal was already paid" };
  if (!w.walletReference || !w.reference) return { action: "review", reason: "The saved payment reference is missing" };
  if (!["gosente", "yo"].includes(String(w.provider))) return { action: "review", reason: "Cash or bank payment; it cannot be checked automatically" };
  if (!check) return { action: "review", reason: "The payment company could not be reached" };
  if (!check.matches) return { action: "review", reason: check.note || "The payment company has no final answer for this payment" };
  if (check.outcome === "failed") return { action: "return", reason: "The payment company confirmed it was not paid" };
  if (check.outcome === "successful") return { action: "review", reason: "The payment company says it WAS paid, although it is marked failed. Nothing was returned" };
  return { action: "review", reason: "The payment company has no final answer yet" };
}

/** Uganda is UTC+3 all year. */
export function kampalaParts(now: Date) {
  const local = new Date(now.getTime() + 3 * 3600000);
  return { date: local.toISOString().slice(0, 10), hour: local.getUTCHours() };
}

/** The night's run is allowed from midnight until 6 am, so a missed midnight pass can catch up. */
export function nightlyDue(now: Date) {
  const { date, hour } = kampalaParts(now);
  return { due: hour < 6, date };
}

export type Summary = {
  date: string;
  returned: Array<{ name: string; amount: number; restored: number; reference: string }>;
  review: Array<{ name: string; amount: number; reference: string; reason: string }>;
  unconfirmed: Array<{ name: string; amount: number; reference: string; provider: string; since: string }>;
  failed_last_day: number;
  balance: { expected: number; actual: number; difference: number; threshold: number; yo: number; gosente: number; bank: number; yo_checked_at: string | null; yo_fresh: boolean } | null;
  balance_error?: string;
  accounts: Array<{ name: string; balance: number }>;
  open_alerts: number;
  errors: string[];
};

const ugx = (n: number) => `UGX ${Math.round(Number(n || 0)).toLocaleString("en-US")}`;
const esc = (s: unknown) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]!));

export function summaryNeedsAttention(s: Summary) {
  return s.review.length > 0 || s.errors.length > 0 || !s.balance || !s.balance.yo_fresh || Math.abs(s.balance.difference) >= s.balance.threshold;
}

export function buildEmail(s: Summary, name: string) {
  const attention = summaryNeedsAttention(s);
  const subject = `Treasury nightly reconciliation - ${s.date} - ${attention ? "needs your attention" : "all balanced"}`;
  const lines: string[] = [`Dear ${name},`, "", `Treasury reconciliation for the night of ${s.date} (Uganda time).`, ""];

  lines.push("FAILED WITHDRAWALS");
  lines.push(`Withdrawals that failed in the last 24 hours: ${s.failed_last_day}.`);
  if (s.returned.length) {
    lines.push(`Returned to the wallet tonight, after the payment company confirmed they were not paid: ${s.returned.length}.`);
    for (const r of s.returned) lines.push(`- ${r.name}: ${ugx(r.amount)} withdrawal, ${ugx(r.restored)} returned including the charge (${r.reference})`);
  } else lines.push("No failed withdrawal was found still holding someone's money, so nothing had to be returned.");
  if (s.review.length) {
    lines.push("", `Need your decision (${s.review.length}) - money NOT returned because the system could not be sure:`);
    for (const r of s.review) lines.push(`- ${r.name}: ${ugx(r.amount)} (${r.reference}) - ${r.reason}`);
  }
  if (s.unconfirmed.length) {
    lines.push("", `Sent but not yet confirmed by the payment company (${s.unconfirmed.length}) - left untouched:`);
    for (const r of s.unconfirmed) lines.push(`- ${r.name}: ${ugx(r.amount)} (${r.reference})`);
  }

  lines.push("", "BALANCE");
  if (s.balance) {
    const b = s.balance;
    lines.push(`Money held: ${ugx(b.actual)} (mobile money ${ugx(b.yo + b.gosente)}, cash at bank ${ugx(b.bank)}).`);
    lines.push(`System accounts total: ${ugx(b.expected)}.`);
    lines.push(Math.abs(b.difference) < b.threshold
      ? `Difference: ${ugx(Math.abs(b.difference))} - within the allowed ${ugx(b.threshold)}. Balanced.`
      : `Difference: ${b.difference >= 0 ? "+" : "-"}${ugx(Math.abs(b.difference))} - above the allowed ${ugx(b.threshold)}. NOT balanced; no figure was adjusted to hide it.`);
    if (!b.yo_fresh) lines.push("Note: the mobile money balance could not be refreshed tonight, so this compares against an older reading.");
  } else lines.push(`The balance could not be worked out tonight${s.balance_error ? `: ${s.balance_error}` : "."}`);
  if (s.accounts.length) {
    lines.push("", "ACCOUNTS");
    for (const a of s.accounts) lines.push(`- ${a.name}: ${ugx(a.balance)}`);
  }
  lines.push("", `Open treasury alerts: ${s.open_alerts}.`);
  if (s.errors.length) {
    lines.push("", "Checks that could not finish:");
    for (const e of s.errors) lines.push(`- ${e}`);
  }
  lines.push("", "No payment was sent or resent by this check.", "Great Agro Coffee");
  const text = lines.join("\n");
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${lines.map((l) =>
    l === "" ? "<br>" : /^[A-Z ]+$/.test(l) ? `<p style="margin:12px 0 4px"><strong>${esc(l)}</strong></p>` : `<div>${esc(l)}</div>`).join("")}</div>`;
  return { subject, text, html };
}

export type ManualState = "returned" | "part_paid" | "no_reference" | "not_checkable" | "unreachable" | "confirmed_failed" | "paid" | "processing" | "no_record";
export type ManualDecision = { state: ManualState; canReturn: boolean; note: string };

/**
 * What an administrator may do in Treasury with a failed withdrawal that still holds the person's money.
 * Owner's rule (2 Jan 2027): returnable only on the payment company's own matching "failed" answer,
 * the same rule the midnight run uses. Everything else is shown with its reason and cannot be returned here.
 */
export function decideManualReturn(w: FailedWithdrawal, check: ProviderCheck | null): ManualDecision {
  const no = (state: ManualState, note: string): ManualDecision => ({ state, canReturn: false, note });
  if (!w.debitHeld) return no("returned", "Already returned to the wallet");
  if (w.partPaid) return no("part_paid", "Part of this withdrawal was already paid. Finish it from the balance-payment page instead");
  if (!w.walletReference) return no("no_reference", "The saved wallet reference is missing, so it cannot be returned here");
  if (!w.reference || !["gosente", "yo"].includes(String(w.provider))) return no("not_checkable", "Cash or bank payment: no payment company can confirm it, so it cannot be returned here");
  if (!check) return no("unreachable", "The payment company could not be reached just now. Try again in a few minutes");
  if (!check.matches) return no("no_record", "The payment company has no record of this payment, so it has not confirmed the failure");
  if (check.outcome === "failed") return { state: "confirmed_failed", canReturn: true, note: "The payment company confirmed it was not paid" };
  if (check.outcome === "successful") return no("paid", "The payment company says it WAS paid. Nothing can be returned");
  return no("processing", "The payment company is still processing it. Wait for its final answer");
}
