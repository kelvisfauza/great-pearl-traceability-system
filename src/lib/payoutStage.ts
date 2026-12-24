// Where an approved request's payment stands; shared by the website's Payout status page and the phone's list.
export type PayoutStage = "approved" | "pending" | "failed" | "released";

export function payoutStage(r: { payout_status?: string | null; payout_completed_at?: string | null }): PayoutStage {
  const p = (r.payout_status || "").toLowerCase();
  if (r.payout_completed_at || ["sent", "completed", "success", "successful", "released", "paid"].includes(p)) return "released";
  if (p === "failed" || p === "error" || p === "reversed") return "failed";
  if (p) return "pending";
  return "approved";
}

export const PAYOUT_STAGE_LABEL: Record<PayoutStage, string> = { approved: "Approved, not sent", pending: "Sending", failed: "Failed", released: "Released" };
