import { describe, expect, it } from "vitest";

import { kampalaMonth, millingCustomers, millingMonth } from "./millingSummary";

describe("milling month figures", () => {
  it("takes the month from the Kampala calendar", () => {
    expect(kampalaMonth(new Date("2026-12-19T08:00:00Z"))).toEqual({ start: "2026-12-01", next: "2027-01-01" });
    // 22:30 UTC on 30 November is already 1 December in Kampala.
    expect(kampalaMonth(new Date("2026-11-30T22:30:00Z"))).toEqual({ start: "2026-12-01", next: "2027-01-01" });
    expect(kampalaMonth(new Date("2026-03-10T08:00:00Z"))).toEqual({ start: "2026-03-01", next: "2026-04-01" });
  });

  it("adds the month up as the website does", () => {
    const month = millingMonth(
      [
        { kgs_hulled: 500, total_amount: 75000, amount_paid: 50000, balance: 25000 },
        { kgs_hulled: 120, total_amount: 18000, amount_paid: 18000, balance: 0 },
      ],
      [{ amount_paid: 10000 }],
      [{ amount: 30000 }],
    );
    expect(month).toEqual({
      jobs: 2,
      kilograms: 620,
      charged: 93000,
      cashReceived: 78000,
      unpaid: 25000,
      expenses: 30000,
      net: 63000,
    });
  });

  it("counts customers and what they owe", () => {
    expect(
      millingCustomers([
        { status: "Active", current_balance: 40000 },
        { status: "active", current_balance: 0 },
        { status: "Active", current_balance: -500 },
      ]),
    ).toEqual({ total: 3, active: 2, owing: 1, owed: 40000 });
  });
});
