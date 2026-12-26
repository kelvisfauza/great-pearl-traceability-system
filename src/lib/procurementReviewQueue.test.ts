import { describe, expect, it } from "vitest";

import {
  comesToProcurement,
  needsReview,
  phoneDecisions,
  providerDescription,
  providerInQueue,
  providerTitle,
  reviewDecisionProblem,
  reviewNoticeMessage,
  reviewState,
  reviewStateLabel,
} from "./procurementReviewQueue";

describe("what Procurement Review lists", () => {
  it("leaves out leave and personal wallet withdrawals", () => {
    expect(comesToProcurement({ type: "Leave", title: "Annual leave" })).toBe(false);
    expect(comesToProcurement({ type: "Withdrawal Request", title: "Wallet" })).toBe(false);
    expect(comesToProcurement({ type: "Expense", title: "Retry failed payout" })).toBe(false);
    expect(comesToProcurement({ type: "Requisition", title: "Fuel for the truck" })).toBe(true);
  });

  it("keeps a provider request while pending or while a meal correction is asked for", () => {
    expect(providerInQueue({ status: "pending" })).toBe(true);
    expect(providerInQueue({ status: "awaiting_finance" })).toBe(false);
    expect(providerInQueue({ status: "awaiting_finance", meal_correction_pending: true })).toBe(true);
  });

  it("asks for a decision only when none is saved or it was sent back", () => {
    expect(needsReview(undefined)).toBe(true);
    expect(needsReview("pending")).toBe(true);
    expect(needsReview("returned")).toBe(true);
    expect(needsReview("approved")).toBe(false);
    expect(needsReview("rejected")).toBe(false);
    expect(reviewStateLabel(reviewState("returned"))).toBe("Sent back by an administrator");
    expect(reviewStateLabel(reviewState(null))).toBe("Waiting for review");
  });

  it("words a provider request as the website does", () => {
    const row = {
      request_type: "meal_plan",
      provider_name: "Mama Joy",
      paper_document_number: "MP-0042",
      invoice_number: null,
      requested_payment_method: "mobile_money",
      phone: "0772000000",
      description: "Lunch for 12",
    };
    expect(providerTitle(row)).toBe("Meal Plan — Mama Joy");
    expect(providerDescription(row)).toBe("Document: MP-0042\nPayment: Mobile money to 0772000000\nLunch for 12");
    expect(providerDescription({ ...row, paper_document_number: null, requested_payment_method: "cash", description: null })).toBe(
      "Payment: Cash",
    );
  });

  it("offers on the phone only the decisions that need no website step", () => {
    const base = { needsAction: true, correction: false, source: "approval_requests", requestType: null, vendorId: null };
    expect(phoneDecisions(base)).toEqual({ canClear: true, canReject: true, onWebsite: null, needsVendor: false });
    expect(phoneDecisions({ ...base, needsAction: false })).toEqual({ canClear: false, canReject: false, onWebsite: null, needsVendor: false });
    const meal = { ...base, source: "provider_submission_requests", requestType: "meal_plan" };
    expect(phoneDecisions(meal)).toMatchObject({ canClear: false, canReject: true, needsVendor: true });
    expect(phoneDecisions({ ...meal, vendorId: "v1" })).toMatchObject({ canClear: true, canReject: true, onWebsite: null });
    expect(phoneDecisions({ ...meal, requestType: "support_staff_per_diem" })).toMatchObject({ canClear: true });
    expect(phoneDecisions({ ...meal, vendorId: "v1", correction: true })).toMatchObject({ canClear: false, canReject: false });
  });

  it("needs a reason to reject, and none to clear", () => {
    expect(reviewDecisionProblem("reject", "  ")).toBe("Write the reason for rejecting this request.");
    expect(reviewDecisionProblem("reject", "Already in store")).toBeNull();
    expect(reviewDecisionProblem("clear", undefined)).toBeNull();
    expect(reviewDecisionProblem("clear", "x".repeat(1001))).not.toBeNull();
  });

  it("says plainly when the administrators' notice could not be confirmed", () => {
    expect(reviewNoticeMessage("clear", { ok: true })).toBe("Cleared for admin approval. The administrators have been told by email and text.");
    expect(reviewNoticeMessage("reject", null)).toContain("could not confirm");
    expect(reviewNoticeMessage("clear", { ok: false })).toContain("The decision is saved");
  });
});
