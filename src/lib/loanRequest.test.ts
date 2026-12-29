import { describe, expect, it } from "vitest";

import { evaluationGuarantorEmails, loanBlocker, loanEvaluationProblem, loanFigures, loanShapeProblem, signatureMatches } from "./loanRequest";

const now = new Date("2026-12-19T08:00:00Z");
const evaluation = { decision: "approve", maxLimit: 900_000, recommended: 600_000, validUntil: "2026-12-26T08:00:00Z" };

describe("pricing a new loan request", () => {
  it("adds the UGX 10,000 evaluation fee to the loan and charges a quick loan 10% a month, weekly", () => {
    const figures = loanFigures({ type: "quick", requested: 200_000, months: 2, frequency: "weekly", salary: 300_000, riskScore: 80 });
    expect(figures).toMatchObject({ principal: 210_000, interest: 42_000, totalRepayable: 252_000, installments: 8, installment: 31_500, riskCoverFee: 0, payout: 200_000 });
  });

  it("caps total interest at 35% and charges a bullet loan 35% in one payment", () => {
    expect(loanFigures({ type: "long_term", requested: 490_000, months: 6, frequency: "monthly", salary: 0, riskScore: 80 })).toMatchObject({ interest: 175_000, totalRepayable: 675_000, installments: 6, installment: 112_500 });
    expect(loanFigures({ type: "long_term", requested: 490_000, months: 2, frequency: "bullet", salary: 0, riskScore: 80 })).toMatchObject({ interest: 175_000, installments: 1, installment: 675_000 });
  });

  it("repays a salary loan with half the monthly salary at 15% a month", () => {
    expect(loanFigures({ type: "pure_salary", requested: 290_000, months: 2, frequency: "weekly", salary: 400_000, riskScore: 80 })).toMatchObject({ frequency: "monthly", interest: 90_000, totalRepayable: 390_000, installments: 2, installment: 200_000 });
  });

  it("cuts risk cover from the payout: none at 70 and above, 5% from 40, 10% below", () => {
    const cover = (riskScore: number) => loanFigures({ type: "quick", requested: 200_000, months: 1, frequency: "weekly", salary: 0, riskScore });
    expect(cover(70)).toMatchObject({ riskCoverFee: 0, payout: 200_000 });
    expect(cover(69)).toMatchObject({ riskCoverFee: 10_000, payout: 190_000, principal: 210_000 });
    expect(cover(39)).toMatchObject({ riskCoverFee: 20_000, payout: 180_000 });
  });
});

describe("what may be asked for", () => {
  it("limits the length of each product and the salary loan to half the salary for its months", () => {
    expect(loanShapeProblem({ type: "quick", requested: 100_000, months: 7, frequency: "weekly", salary: 0 })).toContain("limited to 6 months");
    expect(loanShapeProblem({ type: "pure_salary", requested: 100_000, months: 4, frequency: "monthly", salary: 400_000 })).toContain("limited to 3 months");
    expect(loanShapeProblem({ type: "pure_salary", requested: 400_001, months: 2, frequency: "monthly", salary: 400_000 })).toContain("UGX 400,000");
    expect(loanShapeProblem({ type: "pure_salary", requested: 400_000, months: 2, frequency: "monthly", salary: 400_000 })).toBeNull();
    expect(loanShapeProblem({ type: "pure_salary", requested: 50_000, months: 1, frequency: "monthly", salary: 0 })).toContain("salary is required");
    expect(loanShapeProblem({ type: "quick", requested: 100_000, months: 2, frequency: "monthly", salary: 0 })).toContain("how the Quick Loan is repaid");
  });

  it("needs an evaluation that is not denied, not expired and covers the amount", () => {
    const ask = { type: "quick" as const, requested: 900_000 };
    expect(loanEvaluationProblem(ask, null, now)).toContain("evaluation first");
    expect(loanEvaluationProblem(ask, { ...evaluation, decision: "deny" }, now)).toContain("did not allow");
    expect(loanEvaluationProblem(ask, { ...evaluation, validUntil: "2026-12-19T07:59:00Z" }, now)).toContain("expired");
    expect(loanEvaluationProblem(ask, evaluation, now)).toBeNull();
    expect(loanEvaluationProblem({ ...ask, requested: 900_002 }, evaluation, now)).toContain("UGX 900,000");
    // The salary loan has its own cap instead of the evaluated limit.
    expect(loanEvaluationProblem({ type: "pure_salary", requested: 2_000_000 }, evaluation, now)).toBeNull();
  });

  it("refuses a new request while a loan is overdue, waiting, or its guarantor declined", () => {
    expect(loanBlocker([{ status: "active", defaulted: false }, { status: "completed", defaulted: false }])).toBeNull();
    expect(loanBlocker([{ status: "active", defaulted: true }])).toContain("overdue loan");
    expect(loanBlocker([{ status: "pending_guarantor", defaulted: false }])).toContain("already have a loan request waiting");
    expect(loanBlocker([{ status: "guarantor_declined", defaulted: false }])).toContain("new guarantor");
  });

  it("takes the borrower's saved name as the signature, whatever the capitals", () => {
    expect(signatureMatches("  practice person ", "Practice Person")).toBe(true);
    expect(signatureMatches("Practice", "Practice Person")).toBe(false);
    expect(signatureMatches("", "")).toBe(false);
  });
});

describe("evaluationGuarantorEmails", () => {
  it("sends no guarantor details with a borrower's own check", () => {
    expect(evaluationGuarantorEmails(false, ["a@example.com", "b@example.com"])).toEqual([]);
  });
  it("sends both guarantors with a borrower's own business loan check", () => {
    expect(evaluationGuarantorEmails(false, ["a@example.com", "b@example.com"], "business")).toEqual(["a@example.com", "b@example.com"]);
    expect(evaluationGuarantorEmails(false, ["a@example.com"], "quick")).toEqual([]);
  });
  it("keeps the chosen guarantors for an Admin, HR or Finance review", () => {
    expect(evaluationGuarantorEmails(true, ["a@example.com", undefined, "b@example.com"])).toEqual(["a@example.com", "b@example.com"]);
  });
});
