import { it } from "node:test";
import assert from "node:assert/strict";
import { splitLoanRepayment } from "./loanRepaymentSplit";

it("splits each repayment into its proportional principal and interest", () => {
  assert.deepEqual(
    splitLoanRepayment({ payment: 65_000, loanAmount: 100_000, totalRepayable: 130_000, previouslyPaid: 0 }),
    { principal: 50_000, interest: 15_000 },
  );
});

it("uses previous repayments so the final payment returns exactly the remaining principal", () => {
  assert.deepEqual(
    splitLoanRepayment({ payment: 65_000, loanAmount: 100_000, totalRepayable: 130_000, previouslyPaid: 65_000 }),
    { principal: 50_000, interest: 15_000 },
  );
});

it("allocates a partial payment without changing the loan terms", () => {
  assert.deepEqual(
    splitLoanRepayment({ payment: 30_000, loanAmount: 100_000, totalRepayable: 130_000, previouslyPaid: 0 }),
    { principal: 23_077, interest: 6_923 },
  );
});

it("treats an amount above total repayable as profit rather than principal", () => {
  assert.deepEqual(
    splitLoanRepayment({ payment: 10_000, loanAmount: 100_000, totalRepayable: 130_000, previouslyPaid: 130_000 }),
    { principal: 0, interest: 10_000 },
  );
});

it("returns all remaining principal when a discounted early payoff closes the loan", () => {
  assert.deepEqual(
    splitLoanRepayment({ payment: 913_034, loanAmount: 910_000, totalRepayable: 1_228_500, previouslyPaid: 0, closeLoan: true }),
    { principal: 910_000, interest: 3_034 },
  );
});

it("falls back to unpaid principal when an older loan has no valid total repayable", () => {
  assert.deepEqual(
    splitLoanRepayment({ payment: 40_000, loanAmount: 100_000, totalRepayable: 0, previouslyPaid: 80_000 }),
    { principal: 20_000, interest: 20_000 },
  );
});
