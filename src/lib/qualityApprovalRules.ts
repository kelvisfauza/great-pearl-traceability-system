// Rules for the Head of Quality's review of a submitted assessment. They follow the website's Quality approvals
// tab, so the phone and the website decide, price and record a review the same way.

/** The saved statuses that mean an assessment is waiting for the Head of Quality. */
export const AWAITING_APPROVAL_STATUSES = ["pending_quality_manager", "assessed"] as const;

export interface AssessmentForReview {
  status: string | null;
  qm_action: string | null;
  qm_original_price: number | string | null;
  suggested_price: number | string | null;
  quality_note?: string | null;
}

/** Waiting for the Head of Quality: sent for approval and not yet reviewed. */
export function awaitingApproval(row: Pick<AssessmentForReview, "status" | "qm_action">): boolean {
  return (AWAITING_APPROVAL_STATUSES as readonly string[]).includes(row.status ?? "") && !row.qm_action;
}

/** The price per kilogram the assessor submitted, kept even after the Head of Quality changes it. */
export function submittedPrice(row: Pick<AssessmentForReview, "qm_original_price" | "suggested_price">): number {
  const price = Number(row.qm_original_price ?? row.suggested_price ?? 0);
  return Number.isFinite(price) ? price : 0;
}

export type ReviewDecision = "approve" | "reject";
export type ReviewAction = "approved" | "adjusted" | "rejected";

/** What the review is recorded as: a changed price is "adjusted", the submitted price "approved". */
export function reviewAction(decision: ReviewDecision, pricePerKg: number, submitted: number): ReviewAction {
  if (decision === "reject") return "rejected";
  return pricePerKg !== submitted ? "adjusted" : "approved";
}

/** Why the review cannot be saved, or null: a rejection needs a reason, an approval a price above zero. */
export function reviewProblem(decision: ReviewDecision, pricePerKg: number | undefined, notes: string | undefined): string | null {
  if (decision === "reject") return notes?.trim() ? null : "Give a reason for the rejection.";
  return pricePerKg !== undefined && pricePerKg > 0 ? null : "Enter the approved price per kilogram.";
}

/** The change saved on the assessment, as the website writes it. An approval is final and releases the lot to Finance. */
export function reviewUpdate(
  row: AssessmentForReview,
  action: ReviewAction,
  pricePerKg: number,
  notes: string | undefined,
  reviewer: string,
  at: string,
) {
  const note = notes?.trim() || null;
  const review = {
    qm_reviewed_by: reviewer,
    qm_reviewed_at: at,
    qm_action: action,
    qm_notes: note,
    qm_original_price: submittedPrice(row),
  };
  if (action === "rejected") return { ...review, status: "rejected", reject_final: true, final_price: 0 };
  return {
    ...review,
    status: "approved",
    suggested_price: pricePerKg,
    final_price: pricePerKg,
    quality_note: note || row.quality_note || null,
  };
}

const ACTION_LABELS: Record<string, string> = { approved: "Approved", adjusted: "Approved, price changed", rejected: "Rejected" };

export function reviewActionLabel(action: string | null | undefined): string {
  const key = (action ?? "").trim().toLowerCase();
  return ACTION_LABELS[key] ?? ((action ?? "").trim() || "Reviewed");
}
