import { describe, expect, it } from "vitest";

import {
  comesToProcurement,
  needsReview,
  providerDescription,
  providerInQueue,
  providerTitle,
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
});
