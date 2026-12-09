import { it } from "node:test";
import assert from "node:assert/strict";
import { assessTopUp } from "./loanTopUpRules";
// 300,000 principal, 90,000 interest over 3 months (90 days), started 1 Nov
const loan = { loan_amount: 300000, total_repayable: 390000, remaining_balance: 390000, start_date: "2026-11-01", duration_months: 3 };
const inst = (id: string, due: string, status = "pending", amount_paid = 0) => ({ id, due_date: due, amount_due: 130000, amount_paid, status });
it("blocks when any installment is overdue", () => {
  const r = assessTopUp(loan, [inst("a", "2026-12-01")], "2026-12-09", 200000);
  assert.match(r.blocked!, /overdue/);
});
it("rolls over unpaid principal plus interest accrued to date, not future interest", () => {
  // 30 days elapsed -> 30,000 interest accrued; nothing paid
  const r = assessTopUp(loan, [inst("a", "2026-12-20")], "2026-12-01", 200000);
  assert.equal(r.blocked, null);
  assert.equal(r.rollover, 330000);
  assert.equal(r.deduction, 0);
  assert.equal(r.newPrincipal, 530000);
  assert.equal(r.payout, 200000);
});
it("deducts an installment due within 7 days from the top-up money", () => {
  const r = assessTopUp(loan, [inst("a", "2026-12-05"), inst("b", "2027-01-05")], "2026-12-01", 200000);
  assert.equal(r.deduction, 130000);
  assert.deepEqual(r.settledIds, ["a"]);
  assert.equal(r.rollover, 200000);
  assert.equal(r.payout, 70000);
  assert.equal(r.newPrincipal, 400000);
});
it("does not deduct an installment due in 8 days", () => {
  assert.equal(assessTopUp(loan, [inst("a", "2026-12-09")], "2026-12-01", 200000).deduction, 0);
});
it("refuses a top-up too small to cover the due installment", () => {
  assert.ok(assessTopUp(loan, [inst("a", "2026-12-03")], "2026-12-01", 100000).blocked);
});
it("paid installments are ignored", () => {
  assert.equal(assessTopUp(loan, [inst("a", "2026-11-20", "paid", 130000)], "2026-12-01", 200000).blocked, null);
});
