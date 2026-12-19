// The management side of the 2026 Christmas gifts, shared by the phone's operations and their tests.
// The saved routine christmas_gift_action stays the authority; these repeat its rules so a refusal is said before anything is sent.
export const GIFT_EVIDENCE_MIN = 10;
export const GIFT_EVIDENCE_MAX = 5000;

/** UGX 2,000 for each percentage point, up to UGX 200,000; null for a score that cannot be saved. */
export function giftScoreAmount(score: number): number | null {
  if (!Number.isFinite(score) || score < 0 || score > 100) return null;
  const hundredths = Math.round(score * 100);
  // More than two decimals is refused rather than rounded, so the amount shown is the amount saved.
  if (Math.abs(score * 100 - hundredths) > 1e-6) return null;
  return hundredths * 20;
}

export function giftAssessmentProblem(entry: { score: number; evidence: string; own: boolean }): string | null {
  if (entry.own) return "Another Administrator must assess your own gift.";
  if (giftScoreAmount(entry.score) === null) return "Enter the 2026 performance score as a percentage from 0 to 100, with at most two decimals.";
  const length = entry.evidence.trim().length;
  if (length < GIFT_EVIDENCE_MIN) return "Write the 2026 assessment and supporting evidence (at least 10 characters).";
  if (length > GIFT_EVIDENCE_MAX) return "The assessment is too long. Keep it under 5,000 characters.";
  return null;
}

export function giftStateLabel(status: string): string {
  if (status === "pending_finance") return "Waiting for approval";
  if (status === "ready") return "Approved, waiting to be opened";
  if (status === "paid") return "Opened and credited to the wallet";
  if (status === "rejected") return "Rejected";
  return "Being processed";
}

export interface GiftViewer {
  userId: string;
  employeeId: string;
  canAssess: boolean;
  canDecide: boolean;
}
export interface GiftAwardFacts {
  status: string;
  employee_id: string;
  reviewed_by: string;
}

/** Why this person cannot approve or reject the gift, or null when they can. Nobody decides their own gift or their own assessment. */
export function giftDecisionProblem(award: GiftAwardFacts, viewer: GiftViewer): string | null {
  if (award.status !== "pending_finance") return "This gift was already decided. Refresh the list.";
  if (!viewer.canDecide) return "Only an authorized Finance processor can approve or reject gifts.";
  if (award.reviewed_by === viewer.userId) return "You assessed this gift, so a different approver must decide it.";
  if (award.employee_id === viewer.employeeId) return "This is your own gift, so a different approver must decide it.";
  return null;
}

/** What waits for this person: gifts they may decide, and saved vouchers they may still assess. */
export function giftWork(awards: GiftAwardFacts[], voucherEmployeeIds: string[], viewer: GiftViewer): { waiting: number; toAssess: number } {
  const assessed = new Set(awards.map((award) => award.employee_id));
  return {
    waiting: awards.filter((award) => giftDecisionProblem(award, viewer) === null).length,
    toAssess: viewer.canAssess ? voucherEmployeeIds.filter((id) => id !== viewer.employeeId && !assessed.has(id)).length : 0,
  };
}
