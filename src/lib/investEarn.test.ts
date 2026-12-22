import { describe, expect, it } from "vitest";

import { earlyExit, investProblem, maturityPayout, termProgress } from "./investEarn";

const row = { amount: 200_000, interest_rate: 20, maturity_months: 3, start_date: "2026-12-01", maturity_date: "2027-03-01" };

describe("Invest & Earn rules", () => {
  it("needs at least UGX 100,000 and no more than the wallet holds", () => {
    expect(investProblem(99_999, 500_000)).toBe("Minimum investment is UGX 100,000.");
    expect(investProblem(100_000, 100_000)).toBeNull();
    expect(investProblem(150_000, 120_000)).toBe("You can invest up to UGX 120,000 from your wallet now.");
  });

  it("pays 20% over three months at maturity", () => {
    expect(maturityPayout(100_000)).toEqual({ interest: 20_000, payout: 120_000 });
  });

  it("pays interest for the days held on an early exit, less 5% of that interest", () => {
    // 45 of 90 days: half of 40,000 = 20,000 interest; 5% of it = 1,000.
    const exit = earlyExit(row, new Date("2027-01-15T10:00:00Z"));
    expect(exit).toEqual({ days: 45, interest: 20_000, penalty: 1_000, payout: 219_000 });
  });

  it("returns exactly the amount invested on the first day", () => {
    expect(earlyExit(row, new Date("2026-12-01T09:00:00Z")).payout).toBe(200_000);
  });

  it("charges nothing once the full term has passed, and keeps older rates", () => {
    expect(earlyExit({ ...row, interest_rate: 25 }, new Date("2027-03-05T00:00:00Z"))).toMatchObject({ interest: 50_000, penalty: 0, payout: 250_000 });
  });

  it("counts the days left to maturity", () => {
    expect(termProgress(row, new Date("2027-02-27T00:00:00Z")).daysLeft).toBe(2);
    expect(termProgress(row, new Date("2027-04-01T00:00:00Z"))).toEqual({ daysLeft: 0, progress: 1 });
  });
});
