import { describe, expect, it } from "vitest";

import { installmentSummary, loanIsOpen, loanStateLabel } from "./loanView";

describe("reading a loan on the phone", () => {
  it("names the earliest installment still owed and counts the late ones", () => {
    const rows = [
      { due_date: "2026-11-20", amount_due: 30_000, amount_paid: 30_000, status: "paid" },
      { due_date: "2026-12-10", amount_due: 30_000, amount_paid: 10_000, status: "overdue" },
      { due_date: "2026-12-30", amount_due: 30_000, amount_paid: 0, status: "pending" },
    ];
    expect(installmentSummary(rows, "2026-12-19")).toEqual({ nextDue: { due: "2026-12-10", amount: 20_000 }, overdue: 1 });
    expect(installmentSummary(rows.slice(0, 1), "2026-12-19")).toEqual({ nextDue: null, overdue: 0 });
  });

  it("treats only an active loan as owing, and labels unknown states plainly", () => {
    expect(loanIsOpen("active")).toBe(true);
    expect(loanIsOpen("paid_off")).toBe(false);
    expect(loanStateLabel("pending_guarantor")).toBe("Waiting for guarantor");
    expect(loanStateLabel("some_new_state")).toBe("Some new state");
  });
});
