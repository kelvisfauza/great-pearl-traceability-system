// What Procurement Review lists, shared by the phone read so it follows the website panel
// (src/components/procurement/ProcurementReviewPanel.tsx): which money requests come to Procurement first, what each
// is called and whether it still needs a decision. Change both together.

export const REVIEW_PENDING_STATUSES = [
  "Pending",
  "Pending Admin",
  "Pending Admin Approval",
  "Pending Admin 2",
  "Pending Finance",
  "Finance Approved",
] as const;

const PROVIDER_LABELS: Record<string, string> = {
  meal_plan: "Meal Plan",
  service_provider: "Service Provider Payment",
  support_staff_per_diem: "Support Staff Per Diem",
};

export const providerLabel = (type: string | null): string => PROVIDER_LABELS[String(type)] ?? "Provider Request";

/** Leave and personal wallet withdrawals go to Admin and Finance only; Procurement never reviews them. */
export function comesToProcurement(request: { type: string | null; title: string | null }): boolean {
  if (String(request.type ?? "").toLowerCase() === "leave") return false;
  return !/withdraw|failed payout|retry/i.test(`${request.type ?? ""} ${request.title ?? ""}`);
}

/** A provider request is in the queue while it is pending, or while a correction to an approved meal plan is asked for. */
export const providerInQueue = (row: { status: string; meal_correction_pending?: boolean | null }): boolean =>
  row.status === "pending" || row.meal_correction_pending === true;

export const needsReview = (decision: string | null | undefined): boolean =>
  !decision || decision === "pending" || decision === "returned";

export type ReviewState = "waiting" | "returned" | "approved" | "rejected";

export function reviewState(decision: string | null | undefined): ReviewState {
  if (decision === "approved" || decision === "rejected" || decision === "returned") return decision;
  return "waiting";
}

export function reviewStateLabel(state: ReviewState, correction = false): string {
  if (correction) return "Correction requested";
  if (state === "approved") return "Cleared by Procurement";
  if (state === "rejected") return "Rejected at Procurement";
  if (state === "returned") return "Sent back by an administrator";
  return "Waiting for review";
}

export function providerTitle(row: { request_type: string | null; provider_name: string | null }): string {
  return `${providerLabel(row.request_type)} — ${row.provider_name || "Unnamed"}`;
}

/** The lines the website shows under a provider request: its document, how it is to be paid, then its description. */
export function providerDescription(row: {
  paper_document_number: string | null;
  invoice_number: string | null;
  requested_payment_method: string | null;
  phone: string | null;
  description: string | null;
}): string | null {
  const document = row.paper_document_number || row.invoice_number;
  const lines = [
    document ? `Document: ${document}` : "",
    row.requested_payment_method
      ? `Payment: ${row.requested_payment_method === "cash" ? "Cash" : `Mobile money to ${row.phone ?? ""}`.trim()}`
      : "",
    row.description || "",
  ].filter(Boolean);
  return lines.length ? lines.join("\n") : null;
}
