// What an approver sees of a request after their own approval: where it has reached since. Read-only; it
// describes the saved request in the approver's words and decides nothing.
import { statusKey } from "./navigationActionCounts";
import { withdrawalProgress, type ProgressState, type ProgressStep, type WithdrawalRow } from "./withdrawalProgress";

export interface TrackedRow extends WithdrawalRow {
  admin_approved_1_by?: string | null;
  finance_review_by?: string | null;
}

export interface Approver {
  email: string;
  name: string | null;
}

const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
const mine = (by: string | null | undefined, who: Approver) => same(by, who.email) || same(by, who.name);

/** What this person did on the request, or null when they approved nothing on it. */
export function myPart(row: TrackedRow, who: Approver): string | null {
  if (mine(row.finance_approved_by, who) || mine(row.finance_review_by, who)) return "You released it as Finance";
  if (mine(row.admin_approved_2_by, who)) return "You gave the second Admin approval";
  if (mine(row.admin_approved_1_by, who)) return "You gave the first Admin approval";
  if (mine(row.admin_approved_by, who)) return "You approved it as Admin";
  return null;
}

export interface Track {
  state: ProgressState;
  headline: string;
  detail: string | null;
  steps: ProgressStep[];
}

/** Where a request this person approved stands now. */
export function approvalTrack(row: TrackedRow, nowMs: number = Date.now()): Track {
  const progress = withdrawalProgress(row, nowMs);
  const money = (Number(row.amount) || 0) > 0;
  const payout = (row.payout_status ?? "").trim().toLowerCase();
  const key = statusKey(row.status);
  // The steps are the requester's; only the last one is worded for them ("your phone").
  let steps = progress.steps.map((step) => (step.label === "Money sent to your phone" ? { ...step, label: "Money released" } : step));

  if (progress.state === "stopped") {
    return { state: "stopped", headline: progress.headline, detail: progress.detail?.startsWith("Reason:") ? progress.detail : null, steps };
  }
  if (progress.state === "paid") {
    return { state: "paid", headline: progress.headline === "Paid in cash" ? "Paid in cash" : "Money released", detail: null, steps };
  }
  // A request with no money on it (leave, a change) ends at the approval.
  if (!money && (key === "approved" || key === "fully_approved")) {
    steps = steps.filter((step) => step.label !== "Money released" && step.label !== "Cash paid").map((step) => ({ ...step, state: "done" as const }));
    return { state: "paid", headline: "Approved", detail: null, steps };
  }
  if (progress.state === "checking") return { state: "checking", headline: progress.headline, detail: "The result is not confirmed yet. Do not pay it again.", steps };
  if (progress.headline.startsWith("Released.") && !payout) return { state: "waiting", headline: "Approved. Waiting for Finance to pay", detail: null, steps };
  if (progress.headline === "The payment did not go through") return { state: "waiting", headline: "Payment failed. Waiting for Finance to pay again", detail: null, steps };
  return { state: "waiting", headline: progress.headline, detail: null, steps };
}
