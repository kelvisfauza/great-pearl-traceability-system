import { describe, expect, it } from "vitest";

import { advanceFee, advanceRepayProblem, advanceRequestProblem } from "./salaryAdvance";

const none = { hasActive: false, hasPending: false };

describe("salary advance rules", () => {
  it("allows up to UGX 100,000 with a reason", () => {
    expect(advanceRequestProblem(100_000, "School fees", none)).toBeNull();
    expect(advanceRequestProblem(100_001, "School fees", none)).toBe("Maximum salary advance is UGX 100,000.");
    expect(advanceRequestProblem(50_000, "  ", none)).toBe("Briefly say why you need the advance.");
  });

  it("allows one advance at a time", () => {
    expect(advanceRequestProblem(50_000, "Rent", { hasActive: true, hasPending: false })).toContain("active salary advance");
    expect(advanceRequestProblem(50_000, "Rent", { hasActive: false, hasPending: true })).toContain("waiting for approval");
  });

  it("carries a 4% access fee", () => {
    expect(advanceFee(100_000)).toBe(4000);
    expect(advanceFee(50_000)).toBe(2000);
  });

  it("repays from the wallet's own money, never more than is owed", () => {
    expect(advanceRepayProblem(30_000, 50_000, 40_000)).toBeNull();
    expect(advanceRepayProblem(499, 50_000, 40_000)).toBe("Minimum amount is UGX 500.");
    expect(advanceRepayProblem(50_001, 50_000, 90_000)).toContain("You owe UGX 50,000");
    expect(advanceRepayProblem(45_000, 50_000, 40_000)).toContain("Your wallet has UGX 40,000");
    expect(advanceRepayProblem(1000, 50_000, -200)).toContain("Your wallet has UGX 0");
  });
});
