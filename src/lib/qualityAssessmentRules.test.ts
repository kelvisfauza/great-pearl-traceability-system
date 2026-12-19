import { describe, expect, it } from "vitest";

import { arabicaAssessmentResults, robustaAssessmentResults } from "./assessmentPricing";
import {
  ROUTE_STATUSES,
  assessmentEntryProblem,
  assessmentOutcome,
  assessmentRoute,
  canEnterAssessments,
  isQualityHead,
} from "./qualityAssessmentRules";

const zero = { robustaInArabica: 0, gp1: 0, gp2: 0, less12: 0, pods: 0, husks: 0, stones: 0, discretion: 0 };

describe("Arabica price", () => {
  it("adds the 2,000 premium to clean, dry coffee", () => {
    const r = arabicaAssessmentResults({ ...zero, refPrice: 14000, moisture: 12 });
    // Clean D14 100: bonus (100-82)*50 = 900, premium block capped at 2,000, bonus added once more.
    expect(r.finalPrice).toBe(14000 + 2000 + 900);
    expect(r.qualityNote).toBe("Bonus: Premium Price Applied");
  });

  it("deducts for moisture, defects, below 12 and foreign matter", () => {
    const r = arabicaAssessmentResults({ ...zero, refPrice: 14000, moisture: 15, gp1: 7.6, gp2: 11.8, less12: 1.6, pods: 0.6 });
    const cleanD14 = 100 - 1 - 3.6 - 1.8 - 0.6;
    const bonus = (cleanD14 - 82) * 50;
    const expected = 14000 + Math.min(bonus, 2000) - 1 * 14000 * 0.02 - 3.6 * 50 - 1.8 * 20 + bonus - 0.6 * 100 - 0.6 * 40;
    expect(r.finalPrice).toBeCloseTo(expected, 6);
    expect(r.outturn).toBeCloseTo(100 - 1 - 3.6 - 1.8 - 0.6 - 0.6, 6);
    expect(r.rejectFinal).toBe(false);
  });

  it("rejects above a limit but not at it", () => {
    expect(arabicaAssessmentResults({ ...zero, refPrice: 14000, moisture: 18 }).rejectFinal).toBe(false);
    const over = arabicaAssessmentResults({ ...zero, refPrice: 14000, moisture: 18.1 });
    expect(over.rejectFinal).toBe(true);
    expect(over.finalPrice).toBe("REJECT");
    expect(arabicaAssessmentResults({ ...zero, refPrice: 14000, moisture: 12, robustaInArabica: 3.5 }).rejectFinal).toBe(true);
  });
});

describe("Robusta price", () => {
  const base = { refPrice: 11400, moisture: 14, g1Defects: 3, g2Defects: 8, less12: 0, pods: 0, husks: 0, stones: 0, discretion: 0 };

  it("deducts nothing at 14% moisture, 3% G1 and 8% G2", () => {
    expect(robustaAssessmentResults(base).actualPricePerKg).toBe(11400);
  });

  it("deducts 1% of the reference price per point above each allowance", () => {
    const r = robustaAssessmentResults({ ...base, moisture: 16, g1Defects: 5, g2Defects: 9, less12: 1, pods: 1 });
    // 2 moisture + 2 G1 + 1 G2 + 1 below 12 + 1 pods = 7%
    expect(r.totalDeductionPercent).toBe(7);
    expect(r.actualPricePerKg).toBeCloseTo(11400 * 0.93, 6);
    expect(r.outturn).toBe(100 - 5 - 9 - 1 - 1);
  });

  it("rejects above a limit", () => {
    expect(robustaAssessmentResults({ ...base, husks: 4 }).isRejected).toBe(false);
    expect(robustaAssessmentResults({ ...base, husks: 4.1 }).isRejected).toBe(true);
  });
});

describe("what an assessment saves", () => {
  it("uses the Robusta calculator for Robusta and the Arabica one otherwise", () => {
    const entry = { referencePrice: 11400, moisture: 16, group1: 5 };
    expect(assessmentOutcome("Robusta", entry).pricePerKg).toBeCloseTo(11400 * 0.96, 6);
    expect(assessmentOutcome("arabica", { referencePrice: 14000, moisture: 12 }).pricePerKg).toBe(16900);
  });

  it("saves a rejected lot with no price and the reason", () => {
    const outcome = assessmentOutcome("Arabica", { referencePrice: 14000, moisture: 19 });
    expect(outcome.rejected).toBe(true);
    expect(outcome.pricePerKg).toBe(0);
    expect(outcome.saved.final_price).toBe(0);
    expect(outcome.reason).toBe("Moisture exceeds 18% (19%).");
    expect(assessmentOutcome("Robusta", { referencePrice: 11400, moisture: 14, stones: 5 }).saved.quality_note).toBe(
      "Rejected by Robusta quality limits",
    );
  });

  it("needs moisture, a reference price, and every reading when a sampling order is linked", () => {
    expect(assessmentEntryProblem({ referencePrice: 14000, moisture: 0 }, null)).toBe("Enter the moisture reading.");
    expect(assessmentEntryProblem({ referencePrice: 0, moisture: 13 }, null)).toBe("Enter the reference price per kilogram.");
    expect(assessmentEntryProblem({ referencePrice: 14000, moisture: 13, pods: 120 }, null)).toBe("Pods must be between 0 and 100.");
    expect(assessmentEntryProblem({ referencePrice: 14000, moisture: 13 }, null)).toBeNull();
    expect(assessmentEntryProblem({ referencePrice: 14000, moisture: 13, group1: 2 }, "SO-1")).toBe(
      "Sampling order SO-1 is linked. Fill in all readings from the sample: Group 2 defects, Below 12, Pods, Husks, Stones.",
    );
  });
});

describe("who and where", () => {
  it("lets the head of Quality, managers and administrators finalise", () => {
    expect(isQualityHead({ role: "Quality Manager" })).toBe(true);
    expect(isQualityHead({ role: "User", position: "Head of Quality" })).toBe(true);
    expect(isQualityHead({ role: "Administrator" })).toBe(true);
    expect(isQualityHead({ role: "User", position: "Quality Controller" })).toBe(false);
  });

  it("allows entry only when both the form and the saving routine would", () => {
    expect(canEnterAssessments({ role: "Administrator", permissions: ["Quality Control"] })).toBe(true);
    expect(canEnterAssessments({ role: "Super Admin", permissions: [] })).toBe(true);
    expect(canEnterAssessments({ role: "User", permissions: ["Quality Control:edit", "Quality Control:create"] })).toBe(true);
    // View-only Quality access, or edit without the right to create, cannot save.
    expect(canEnterAssessments({ role: "User", permissions: ["Quality Control:view"] })).toBe(false);
    expect(canEnterAssessments({ role: "User", permissions: ["Quality Control:edit"] })).toBe(false);
    expect(canEnterAssessments({ role: "User", permissions: ["Quality Control"] })).toBe(false);
    expect(canEnterAssessments({ role: "User", permissions: ["Store Management"] })).toBe(false);
  });

  it("sends rejections to review, a head's assessment to Finance and the rest for approval", () => {
    expect(assessmentRoute(true, true)).toBe("rejected");
    expect(assessmentRoute(false, true)).toBe("finance");
    expect(assessmentRoute(false, false)).toBe("approval");
    expect(ROUTE_STATUSES.finance.assessment).toBe("approved");
    expect(ROUTE_STATUSES.approval.assessment).toBe("pending_quality_manager");
    expect(ROUTE_STATUSES.rejected.deliveryThen).toBe("QUALITY_REJECTED");
  });
});
