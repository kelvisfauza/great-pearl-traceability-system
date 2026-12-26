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

/**
 * What Procurement may decide from the phone. Corrections to an approved meal plan and requests that still need a
 * vendor account chosen are handled on the website, where those steps live; a rejection needs no vendor account.
 */
export function phoneDecisions(request: {
  needsAction: boolean;
  correction: boolean;
  source: string;
  requestType: string | null;
  vendorId: string | null;
}): { canClear: boolean; canReject: boolean; onWebsite: string | null; needsVendor: boolean } {
  if (!request.needsAction) return { canClear: false, canReject: false, onWebsite: null, needsVendor: false };
  if (request.correction)
    return { canClear: false, canReject: false, onWebsite: "Correct this approved meal plan on the website.", needsVendor: false };
  const needsVendor =
    request.source === "provider_submission_requests" &&
    ["meal_plan", "service_provider"].includes(String(request.requestType)) &&
    !request.vendorId;
  return {
    canClear: !needsVendor,
    canReject: true,
    onWebsite: needsVendor ? "Choose a vendor account on the website before clearing this request." : null,
    // A phone app that can choose the vendor account clears it there; older installed apps follow onWebsite.
    needsVendor,
  };
}

/** Why a decision cannot be saved as typed, or null. A rejection needs its reason. */
export function reviewDecisionProblem(decision: "clear" | "reject", notes: string | undefined): string | null {
  const text = (notes ?? "").trim();
  if (decision === "reject" && !text) return "Write the reason for rejecting this request.";
  if (text.length > 1000) return "Keep the observations under 1,000 characters.";
  return null;
}

/** What to tell the reviewer once the decision is saved, from the administrators' notice service's answer. */
export function reviewNoticeMessage(
  decision: "clear" | "reject",
  answer: { ok?: boolean; already_notified?: boolean } | null,
): string {
  const saved = decision === "clear" ? "Cleared for admin approval." : "Rejected at Procurement.";
  if (answer?.ok === true) return `${saved} The administrators have been told by email and text.`;
  return `${saved} The decision is saved, but we could not confirm that the administrators were told. Let them know.`;
}
