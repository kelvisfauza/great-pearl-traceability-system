// Where a person's own withdrawal request stands, in the order the money moves: asked, Admin, a second
// Admin for large amounts, Finance, then the payment itself. Read-only: it describes the saved request and
// decides nothing. Messages never name the payment company (owner rule), with one exception the owner asked
// for on 2 Jan 2027: a payment waiting for approval on Yo Payments says so and names who it was sent to.
import { statusKey } from "./navigationActionCounts";
import { WITHDRAWAL_SECOND_APPROVER_THRESHOLD } from "./withdrawalApprovalRules";

export type StepState = "done" | "now" | "later" | "stopped";
export type ProgressState = "waiting" | "checking" | "paid" | "stopped";

export interface WithdrawalRow {
  status: string | null;
  amount: number | string | null;
  created_at: string | null;
  admin_approved_at?: string | null;
  admin_approved_by?: string | null;
  admin_approved_2_at?: string | null;
  admin_approved_2_by?: string | null;
  requires_three_approvals?: boolean | null;
  finance_approved_at?: string | null;
  finance_approved_by?: string | null;
  payout_status?: string | null;
  payout_completed_at?: string | null;
  rejection_reason?: string | null;
  rejection_comments?: string | null;
  disbursement_method?: string | null;
  payout_provider?: string | null;
  /** The saved request details; only the Yo approval note and the finance switch wait are read. */
  details?: unknown;
}

// A payment Yo accepted but an administrator must still approve on its website. Shown as waiting until it
// is confirmed; after this long without a confirmation the saved "sent" status stands as before.
const YO_APPROVAL_SHOWN_MS = 24 * 60 * 60 * 1000;
const record = (value: unknown): Record<string, unknown> | null => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
function yoApprovalWaiting(row: WithdrawalRow, nowMs: number): { name: string | null; failed: boolean } | null {
  const note = record(record(row.details)?.["yo_approval"]);
  if (!note || note["confirmed_at"]) return null;
  if (note["provider_status"] === "failed") return { name: null, failed: true };
  const sent = Date.parse(String(note["sent_at"] ?? ""));
  if (!Number.isFinite(sent) || nowMs - sent > YO_APPROVAL_SHOWN_MS) return null;
  const name = typeof note["sent_to_name"] === "string" ? note["sent_to_name"].trim() : "";
  return { name: name || null, failed: false };
}
const switchWaiting = (row: WithdrawalRow) => record(record(row.details)?.["finance_switch"])?.["state"] === "waiting";

export interface ProgressStep {
  label: string;
  state: StepState;
  /** Who did it or what is happening, or null. */
  note: string | null;
  at: string | null;
}

export interface WithdrawalProgress {
  state: ProgressState;
  headline: string;
  detail: string | null;
  steps: ProgressStep[];
}

const PAID = new Set(["sent", "cash_disbursed", "settled_offline", "completed", "success", "successful"]);
const STOPPED = new Set(["rejected", "expired", "cancelled", "canceled", "failed", "declined"]);
const AFTER_ADMIN = new Set(["pending_admin_2", "pending_finance", "admin_approved", "approved", "fully_approved", "pending_funding"]);
const AFTER_SECOND = new Set(["pending_finance", "admin_approved", "approved", "fully_approved", "pending_funding"]);
const AFTER_FINANCE = new Set(["approved", "fully_approved", "pending_funding"]);

const iso = (value: string | null | undefined) => {
  if (!value) return null;
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
};

const automatic = (by: string | null | undefined) => /^\s*(auto|system)/i.test(by ?? "");
const approver = (by: string | null | undefined) => {
  const name = (by ?? "").trim();
  if (!name) return null;
  if (automatic(name)) return "Approved automatically";
  // An email address is not shown: only a saved name is.
  return name.includes("@") ? null : `By ${name}`;
};

/** True when a second, different administrator is part of this request's path. */
export function needsSecondAdmin(row: WithdrawalRow): boolean {
  return (
    (Number(row.amount) || 0) > WITHDRAWAL_SECOND_APPROVER_THRESHOLD ||
    row.requires_three_approvals === true ||
    Boolean(row.admin_approved_2_at) ||
    statusKey(row.status) === "pending_admin_2"
  );
}

export function withdrawalProgress(row: WithdrawalRow, nowMs: number = Date.now()): WithdrawalProgress {
  const key = statusKey(row.status);
  const payout = (row.payout_status ?? "").trim().toLowerCase();
  const cash = payout === "cash_disbursed" || payout === "settled_offline" || (row.disbursement_method ?? "").toLowerCase() === "cash";
  const second = needsSecondAdmin(row);
  const stopped = STOPPED.has(key) || payout === "cancelled";
  const yoWait = !stopped && payout === "sent" ? yoApprovalWaiting(row, nowMs) : null;
  const paid = !stopped && PAID.has(payout) && !yoWait;

  const adminDone = Boolean(row.admin_approved_at) || AFTER_ADMIN.has(key) || paid;
  const secondDone = Boolean(row.admin_approved_2_at) || AFTER_SECOND.has(key) || paid;
  const financeDone = Boolean(row.finance_approved_at) || AFTER_FINANCE.has(key) || paid;

  const parts: { label: string; done: boolean; note: string | null; at: string | null }[] = [
    { label: "Request received", done: true, note: null, at: iso(row.created_at) },
    { label: "Admin approval", done: adminDone, note: approver(row.admin_approved_by), at: iso(row.admin_approved_at) },
    ...(second ? [{ label: "Second Admin approval", done: adminDone && secondDone, note: approver(row.admin_approved_2_by), at: iso(row.admin_approved_2_at) }] : []),
    { label: "Finance release", done: adminDone && (!second || secondDone) && financeDone, note: approver(row.finance_approved_by), at: iso(row.finance_approved_at) },
    { label: cash ? "Cash paid" : "Money sent to your phone", done: paid, note: null, at: paid ? iso(row.payout_completed_at) : null },
  ];

  // The first step not finished is where the request is now; nothing after it can be finished.
  const at = parts.findIndex((part) => !part.done);
  const current = at === -1 ? parts.length : at;
  const steps: ProgressStep[] = parts.map((part, index) => ({
    label: part.label,
    state: index < current ? "done" : index > current ? "later" : stopped ? "stopped" : "now",
    note: index < current ? part.note : null,
    at: index < current ? part.at : null,
  }));
  const here = parts[current]?.label ?? "";

  if (stopped) {
    const reason = (row.rejection_reason || row.rejection_comments || "").trim();
    const expired = key === "expired";
    const cancelled = key === "cancelled" || key === "canceled";
    return {
      state: "stopped",
      headline: expired ? "Expired before it was approved" : cancelled ? "Cancelled" : key === "failed" || key === "declined" ? "Not paid" : "Rejected",
      detail: expired
        ? "Nobody finished approving it in time, so nothing left your wallet. You can ask again."
        : cancelled
          ? "This request was cancelled and nothing left your wallet."
          : reason
            ? `Reason: ${reason}`
            : null,
      steps,
    };
  }

  if (paid) {
    return {
      state: "paid",
      headline: cash ? "Paid in cash" : "Sent to your phone",
      detail: null,
      steps,
    };
  }

  if (yoWait) {
    if (yoWait.failed)
      return { state: "checking", headline: "Payment is being confirmed", detail: "The payment was not approved on Yo Payments. Finance is checking it; please do not ask again until this updates.", steps };
    const to = yoWait.name ? `Sent to ${yoWait.name} for approval on Yo Payments` : "Sent for approval on Yo Payments";
    return {
      state: "waiting",
      headline: to,
      detail: "The money reaches your phone as soon as it is approved there.",
      steps: steps.map((step, index) => (index === current ? { ...step, note: to } : step)),
    };
  }

  if (payout === "uncertain") {
    return {
      state: "checking",
      headline: "Payment is being confirmed",
      detail: "The payment was sent but its result is not confirmed yet. Please do not ask again; this updates once it is confirmed.",
      steps,
    };
  }

  if (key === "pending_funding") {
    return {
      state: "waiting",
      headline: "Approved. Waiting to be sent",
      detail: "It is sent to your phone automatically. If it cannot be sent within 12 hours it is cancelled and the money stays in your wallet.",
      steps,
    };
  }

  if (here === "Admin approval") {
    return { state: "waiting", headline: "Waiting for Admin approval", detail: second ? "Withdrawals above UGX 150,000 need two administrators, then Finance." : "After Admin approves, Finance releases the money.", steps };
  }
  if (here === "Second Admin approval") {
    return { state: "waiting", headline: "Waiting for a second Admin", detail: "Withdrawals above UGX 150,000 need two different administrators.", steps };
  }
  if (here === "Finance release") {
    return { state: "waiting", headline: "Approved. Waiting for Finance to release the money", detail: null, steps };
  }
  if (payout === "failed" && switchWaiting(row)) {
    return {
      state: "waiting",
      headline: "Approved. Waiting to be sent",
      detail: "The payment could not be sent yet. It is sent automatically as soon as possible; if it cannot be sent within 12 hours it is cancelled and the money stays in your wallet.",
      steps,
    };
  }
  return {
    state: "waiting",
    headline: payout === "failed" ? "The payment did not go through" : "Released. The payment is on its way",
    detail: payout === "failed" ? "No money left your wallet. Finance will send it again or pay you in cash." : null,
    steps,
  };
}

/** Still moving: shown first, and kept on the list however old it is. */
export const withdrawalInProgress = (progress: WithdrawalProgress) => progress.state === "waiting" || progress.state === "checking";
