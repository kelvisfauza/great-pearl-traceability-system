import { describe, expect, it } from "vitest";

import { outstandingBalance, paidPercent, sourceLabel, stageLabel, stateLabel, trackerState } from "./paymentTracker";

describe("payment tracker wording and sums", () => {
  it("names each stage as the website does", () => {
    expect(stageLabel(0, 0)).toBe("Paid in full");
    expect(stageLabel(2, 0)).toBe("Balance paid");
    expect(stageLabel(0, 5000)).toBe("Part payment 1");
    expect(stageLabel(1, 100)).toBe("Part payment 2");
  });

  it("counts only part-paid balances as still owed", () => {
    expect(
      outstandingBalance([
        { status: "part_paid", balance: 100000 },
        { status: "part_paid", balance: 340500 },
        { status: "balance_rejected", balance: 143750 },
        { status: "fully_paid", balance: 0 },
      ]),
    ).toBe(440500);
  });

  it("labels states and sources, and keeps the paid share between 0 and 100", () => {
    expect(stateLabel(trackerState("balance_rejected"))).toBe("Balance rejected");
    expect(stateLabel(trackerState("fully_paid"))).toBe("Fully paid");
    expect(sourceLabel("provider")).toBe("Meal plan / provider");
    expect(sourceLabel("something_new")).toBe("something new");
    expect(paidPercent(200000, 50000)).toBe(25);
    expect(paidPercent(0, 50000)).toBe(0);
    expect(paidPercent(100, 250)).toBe(100);
  });
});
