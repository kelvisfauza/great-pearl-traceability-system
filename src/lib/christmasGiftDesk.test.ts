import { describe, expect, it } from "vitest";

import { giftAssessmentProblem, giftDecisionProblem, giftScoreAmount, giftStateLabel, giftWork } from "./christmasGiftDesk";

const viewer = { userId: "u-me", employeeId: "e-me", canAssess: true, canDecide: true };
const award = (over: Partial<{ status: string; employee_id: string; reviewed_by: string }> = {}) => ({ status: "pending_finance", employee_id: "e-alex", reviewed_by: "u-other", ...over });

describe("Christmas gift management rules", () => {
  it("pays UGX 2,000 for each percentage point up to UGX 200,000", () => {
    expect(giftScoreAmount(100)).toBe(200_000);
    expect(giftScoreAmount(75)).toBe(150_000);
    expect(giftScoreAmount(50)).toBe(100_000);
    expect(giftScoreAmount(33.33)).toBe(66_660);
    expect(giftScoreAmount(0)).toBe(0);
  });
  it("refuses a score outside 0 to 100 or with more than two decimals", () => {
    for (const score of [-1, 100.01, NaN, Infinity, 33.333]) expect(giftScoreAmount(score)).toBeNull();
  });
  it("needs a real assessment and never one's own gift", () => {
    expect(giftAssessmentProblem({ score: 80, evidence: "Met every target in 2026", own: false })).toBeNull();
    expect(giftAssessmentProblem({ score: 80, evidence: "good", own: false })).toMatch(/at least 10/);
    expect(giftAssessmentProblem({ score: 120, evidence: "Met every target in 2026", own: false })).toMatch(/0 to 100/);
    expect(giftAssessmentProblem({ score: 80, evidence: "Met every target in 2026", own: true })).toMatch(/Another Administrator/);
  });
  it("lets only a different authorized person decide a waiting gift", () => {
    expect(giftDecisionProblem(award(), viewer)).toBeNull();
    expect(giftDecisionProblem(award({ reviewed_by: "u-me" }), viewer)).toMatch(/different approver/);
    expect(giftDecisionProblem(award({ employee_id: "e-me" }), viewer)).toMatch(/your own gift/);
    expect(giftDecisionProblem(award({ status: "ready" }), viewer)).toMatch(/already decided/);
    expect(giftDecisionProblem(award(), { ...viewer, canDecide: false })).toMatch(/Finance processor/);
  });
  it("counts gifts to decide and saved vouchers still to assess", () => {
    const awards = [award(), award({ employee_id: "e-ben", reviewed_by: "u-me" }), award({ employee_id: "e-cat", status: "ready" })];
    expect(giftWork(awards, ["e-alex", "e-dan", "e-eve", "e-me"], viewer)).toEqual({ waiting: 1, toAssess: 2 });
    expect(giftWork(awards, ["e-dan"], { ...viewer, canAssess: false })).toEqual({ waiting: 1, toAssess: 0 });
  });
  it("names each stage in plain words", () => {
    expect(giftStateLabel("pending_finance")).toBe("Waiting for approval");
    expect(giftStateLabel("paid")).toBe("Opened and credited to the wallet");
    expect(giftStateLabel("something_new")).toBe("Being processed");
  });
});
