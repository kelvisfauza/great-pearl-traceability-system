import { describe, expect, it } from "vitest";

import { awaitingApproval, reviewAction, reviewActionLabel, reviewProblem, reviewUpdate, submittedPrice } from "./qualityApprovalRules";

const row = { status: "pending_quality_manager", qm_action: null, qm_original_price: null, suggested_price: 15500, quality_note: "Standard price" };

describe("the Head of Quality's review", () => {
  it("lists only assessments sent for approval and not yet reviewed", () => {
    expect(awaitingApproval(row)).toBe(true);
    expect(awaitingApproval({ status: "assessed", qm_action: null })).toBe(true);
    expect(awaitingApproval({ status: "pending_quality_manager", qm_action: "approved" })).toBe(false);
    expect(awaitingApproval({ status: "approved", qm_action: null })).toBe(false);
    expect(awaitingApproval({ status: "rejected", qm_action: null })).toBe(false);
  });

  it("keeps the price the assessor submitted", () => {
    expect(submittedPrice(row)).toBe(15500);
    expect(submittedPrice({ qm_original_price: 15000, suggested_price: 15500 })).toBe(15000);
  });

  it("records an unchanged price as approved and a changed one as adjusted", () => {
    expect(reviewAction("approve", 15500, 15500)).toBe("approved");
    expect(reviewAction("approve", 15000, 15500)).toBe("adjusted");
    expect(reviewAction("reject", 15500, 15500)).toBe("rejected");
  });

  it("needs a reason to reject and a price above zero to approve", () => {
    expect(reviewProblem("reject", undefined, "  ")).toBe("Give a reason for the rejection.");
    expect(reviewProblem("reject", undefined, "Too wet")).toBeNull();
    expect(reviewProblem("approve", 0, undefined)).toBe("Enter the approved price per kilogram.");
    expect(reviewProblem("approve", undefined, undefined)).toBe("Enter the approved price per kilogram.");
    expect(reviewProblem("approve", 15500, undefined)).toBeNull();
  });

  it("makes an approval final at the approved price", () => {
    expect(reviewUpdate(row, "adjusted", 15000, " Slightly wet ", "Head Person", "2026-12-19T07:00:00.000Z")).toEqual({
      qm_reviewed_by: "Head Person",
      qm_reviewed_at: "2026-12-19T07:00:00.000Z",
      qm_action: "adjusted",
      qm_notes: "Slightly wet",
      qm_original_price: 15500,
      status: "approved",
      suggested_price: 15000,
      final_price: 15000,
      quality_note: "Slightly wet",
    });
    expect(reviewUpdate(row, "approved", 15500, undefined, "Head Person", "t")).toMatchObject({ quality_note: "Standard price" });
  });

  it("saves a rejection with no price", () => {
    expect(reviewUpdate(row, "rejected", 0, "Too wet", "Head Person", "t")).toEqual({
      qm_reviewed_by: "Head Person",
      qm_reviewed_at: "t",
      qm_action: "rejected",
      qm_notes: "Too wet",
      qm_original_price: 15500,
      status: "rejected",
      reject_final: true,
      final_price: 0,
    });
  });

  it("names a review in plain words", () => {
    expect(reviewActionLabel("adjusted")).toBe("Approved, price changed");
    expect(reviewActionLabel(null)).toBe("Reviewed");
  });
});
