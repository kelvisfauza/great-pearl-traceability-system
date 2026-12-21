import { describe, expect, it } from "vitest";

import { firstPayrollDay, loanApprovedSms, loanDisbursement, loanReview, loanSchedule, type ReviewLoan } from "./loanApproval";

const loan = (over: Record<string, unknown> = {}) =>
  ({
    id: "a1000000-0000-4000-8000-000000000001",
    status: "pending_admin",
    loan_type: "long_term",
    employee_name: "Ben Borrower",
    employee_email: "ben@example.com",
    loan_amount: 110_000,
    original_loan_amount: null,
    total_repayable: 132_000,
    duration_months: 2,
    repayment_frequency: "monthly",
    total_weeks: null,
    weekly_installment: null,
    is_topup: false,
    topup_installment_deduction: 0,
    risk_cover_fee: 5_000,
    guarantor_email: "sam@example.com",
    guarantor2_email: null,
    guarantor_approved: true,
    guarantor_declined: false,
    terms_accepted: true,
    terms_signature: "Ben Borrower",
    admin_approved: false,
    revision_amount: null,
    ...over,
  }) as ReviewLoan;
const admin = { email: "Ada@example.com", isAdmin: true };
const amounts = (schedule: ReturnType<typeof loanSchedule>) => ("problem" in schedule ? [] : schedule.installments.map((i) => i.amount_due));
const dues = (schedule: ReturnType<typeof loanSchedule>) => ("problem" in schedule ? [] : schedule.installments.map((i) => i.due_date));

describe("what reaches the wallet", () => {
  it("is the loan less the 10,000 evaluation fee and the risk cover", () => {
    expect(loanDisbursement(loan())).toBe(95_000);
    expect(loanDisbursement(loan({ risk_cover_fee: 0 }))).toBe(100_000);
  });
  it("for a top-up is the new money less the fee and installments due within 7 days, with no risk cover", () => {
    expect(loanDisbursement(loan({ is_topup: true, loan_amount: 320_000, original_loan_amount: 200_000, topup_installment_deduction: 40_000, risk_cover_fee: 9_999 }))).toBe(150_000);
  });
  it("is never below zero", () => {
    expect(loanDisbursement(loan({ is_topup: true, loan_amount: 60_000, original_loan_amount: 30_000, topup_installment_deduction: 40_000 }))).toBe(0);
  });
});

describe("who may decide a loan", () => {
  it("offers both decisions when guarantor and terms are in place", () => {
    expect(loanReview(loan(), admin)).toEqual({ stage: "Admin approval", canApprove: true, canReject: true, note: null });
  });
  it("shows nothing to staff who are not administrators", () => {
    expect(loanReview(loan(), { email: "x@example.com", isAdmin: false })).toBeNull();
  });
  it("lets nobody decide a loan they asked for or guarantee", () => {
    for (const mine of [{ employee_email: "ada@example.com" }, { guarantor_email: "ADA@example.com" }, { guarantor2_email: "ada@example.com" }]) {
      expect(loanReview(loan(mine), admin)).toMatchObject({ canApprove: false, canReject: false });
    }
  });
  it("cannot approve before the guarantor approves or the terms are signed, but can reject", () => {
    expect(loanReview(loan({ guarantor_approved: false }), admin)).toMatchObject({ canApprove: false, canReject: true, note: "The required guarantor must approve first." });
    expect(loanReview(loan({ terms_signature: " " }), admin)).toMatchObject({ canApprove: false, canReject: true });
  });
  it("needs both guarantors on a business loan and none on a pure salary loan", () => {
    expect(loanReview(loan({ loan_type: "business" }), admin)?.canApprove).toBe(false);
    expect(loanReview(loan({ loan_type: "business", guarantor2_email: "kim@example.com", guarantor2_approved: true }), admin)?.canApprove).toBe(true);
    expect(loanReview(loan({ loan_type: "pure_salary", guarantor_email: null, guarantor_approved: false }), admin)?.canApprove).toBe(true);
  });
  it("only shows a loan still with the guarantor or the borrower", () => {
    expect(loanReview(loan({ status: "pending_guarantor", guarantor_approved: false }), admin)).toMatchObject({ canApprove: false, canReject: false, stage: "Guarantor approval" });
    expect(loanReview(loan({ status: "counter_offered" }), admin)).toMatchObject({ canApprove: false, canReject: false });
    expect(loanReview(loan({ status: "revision_pending_signature" }), admin)).toMatchObject({ canApprove: false, canReject: true });
    expect(loanReview(loan({ status: "active" }), admin)).toBeNull();
  });
});

describe("repayment installments", () => {
  it("monthly: equal installments one month apart from the approval day", () => {
    const schedule = loanSchedule(loan(), 0, "2026-12-21");
    expect(schedule).toMatchObject({ startDate: "2026-12-21", endDate: "2027-02-21", nextDeductionDate: "2027-01-21" });
    expect(dues(schedule)).toEqual(["2027-01-21", "2027-02-21"]);
    expect(amounts(schedule)).toEqual([66_000, 66_000]);
  });
  it("rounds each installment up to a whole shilling", () => {
    expect(amounts(loanSchedule(loan({ total_repayable: 100_000, duration_months: 3 }), 0, "2026-12-21"))).toEqual([33_334, 33_334, 33_334]);
  });
  it("bullet: one installment at the end", () => {
    const schedule = loanSchedule(loan({ repayment_frequency: "bullet", duration_months: 3 }), 0, "2026-12-21");
    expect(dues(schedule)).toEqual(["2027-03-21"]);
    expect(amounts(schedule)).toEqual([132_000]);
  });
  it("weekly: four weeks a month, the last week taking what is left", () => {
    const schedule = loanSchedule(loan({ loan_type: "quick", repayment_frequency: "weekly", duration_months: 1, total_repayable: 121_000, weekly_installment: 30_250 }), 0, "2026-12-21");
    expect(dues(schedule)).toEqual(["2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18"]);
    expect(amounts(schedule)).toEqual([30_250, 30_250, 30_250, 30_250]);
    expect(amounts(loanSchedule(loan({ repayment_frequency: "weekly", duration_months: 1, total_repayable: 100_001 }), 0, "2026-12-21"))).toEqual([25_001, 25_001, 25_001, 24_998]);
  });
  it("pure salary before payday: half the salary on the 27th, the other half on the month's last day, then each 27th", () => {
    const schedule = loanSchedule(loan({ loan_type: "pure_salary", total_repayable: 230_000 }), 200_000, "2026-12-21");
    expect(dues(schedule)).toEqual(["2026-12-27", "2026-12-31", "2027-01-27"]);
    expect(amounts(schedule)).toEqual([100_000, 100_000, 30_000]);
    expect(schedule).toMatchObject({ nextDeductionDate: "2026-12-27" });
  });
  it("pure salary after payday starts on next month's 27th with no month-end half", () => {
    expect(firstPayrollDay("2026-12-28")).toBe("2027-01-27");
    expect(firstPayrollDay("2026-12-27")).toBe("2026-12-27");
    expect(dues(loanSchedule(loan({ loan_type: "pure_salary", total_repayable: 150_000 }), 200_000, "2026-12-28"))).toEqual(["2027-01-27", "2027-02-27"]);
  });
  it("refuses a pure salary loan with no salary saved, and a loan with no figures", () => {
    expect(loanSchedule(loan({ loan_type: "pure_salary" }), 0, "2026-12-21")).toHaveProperty("problem");
    expect(loanSchedule(loan({ total_repayable: 0 }), 0, "2026-12-21")).toHaveProperty("problem");
  });
  it("always covers the loan, overshooting by less than a shilling an installment", () => {
    for (const total of [132_000, 100_001, 99_999, 1_234_567]) {
      for (const over of [{}, { repayment_frequency: "weekly" }, { loan_type: "pure_salary" }, { repayment_frequency: "bullet" }]) {
        const schedule = loanSchedule(loan({ total_repayable: total, duration_months: 3, ...over }), 333_333, "2026-12-21");
        const sum = amounts(schedule).reduce((a, b) => a + b, 0);
        expect(sum).toBeGreaterThanOrEqual(total);
        expect(sum).toBeLessThan(total + amounts(schedule).length);
      }
    }
  });
});

describe("the borrower's text", () => {
  it("names the loan, the installments and the first deduction", () => {
    expect(loanApprovedSms(loan(), 95_000, "2027-01-21")).toBe(
      "Dear Ben Borrower, your loan of UGX 110,000 has been approved and disbursed to your wallet. Repayment: UGX 66,000/month for 2 month(s). First deduction: 21 Jan 2027. Total repayable: UGX 132,000. - Great Agro Coffee",
    );
  });
});
