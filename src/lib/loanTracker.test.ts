import { describe, expect, it } from "vitest";

import { daysAhead, installmentOverdue, nextRepayment, repaymentAmountProblem, ugandaMobile, ugandaToday } from "./loanTracker";

const row = (dueDate: string, amountDue: number, amountPaid = 0, status = "pending") => ({ dueDate, amountDue, amountPaid, status });

describe("loan tracker", () => {
  it("takes today from Uganda, not from the server's clock", () => {
    expect(ugandaToday(new Date("2026-12-24T22:30:00Z"))).toBe("2026-12-25");
  });
  it("counts an installment as late only after its due day", () => {
    expect(installmentOverdue(row("2026-12-25", 50_000), "2026-12-25")).toBe(false);
    expect(installmentOverdue(row("2026-12-24", 50_000), "2026-12-25")).toBe(true);
    expect(installmentOverdue(row("2026-12-01", 50_000, 50_000, "paid"), "2026-12-25")).toBe(false);
  });
  it("names the earliest open installment as the next repayment and adds up what is late", () => {
    const next = nextRepayment([row("2027-01-10", 60_000), row("2026-12-20", 60_000, 20_000, "overdue"), row("2026-11-20", 60_000, 60_000, "paid"), row("2026-12-01", 60_000, 0, "waived")], "2026-12-25");
    expect(next).toEqual({ dueDate: "2026-12-20", amount: 40_000, overdue: 1, overdueAmount: 40_000 });
    expect(nextRepayment([], "2026-12-25")).toEqual({ dueDate: null, amount: 0, overdue: 0, overdueAmount: 0 });
  });
  it("works out the week ahead across a year end", () => {
    expect(daysAhead("2026-12-28", 7)).toBe("2027-01-04");
  });
  it("accepts a mobile money number however it is written and refuses anything else", () => {
    expect(ugandaMobile("0772 123456")).toBe("256772123456");
    expect(ugandaMobile("+256 772-123-456")).toBe("256772123456");
    expect(ugandaMobile("772123456")).toBe("256772123456");
    expect(ugandaMobile("0414 123456")).toBeNull();
    expect(ugandaMobile("")).toBeNull();
    expect(ugandaMobile(null)).toBeNull();
  });
  it("never asks for more than closes the loan today, or for less than UGX 500 unless that is all that is owed", () => {
    expect(repaymentAmountProblem(50_000, 120_000)).toBeNull();
    expect(repaymentAmountProblem(120_000, 120_000)).toBeNull();
    expect(repaymentAmountProblem(120_001, 120_000)).toBe("The most that can be paid on this loan now is UGX 120,000.");
    expect(repaymentAmountProblem(400, 120_000)).toBe("Minimum amount is UGX 500.");
    expect(repaymentAmountProblem(400, 400)).toBeNull();
    expect(repaymentAmountProblem(1000.5, 120_000)).toBe("Enter the amount in whole shillings.");
    expect(repaymentAmountProblem(1000, 0)).toBe("Nothing is owed on this loan.");
  });
});
