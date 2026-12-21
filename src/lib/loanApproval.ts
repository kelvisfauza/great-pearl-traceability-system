// How an administrator's loan approval is worked out for the phone: who may decide, what reaches the wallet,
// and the repayment installments. These follow the website's approval in QuickLoans step for step; the save
// itself is the database routine approve_loan_and_disburse, which works the paid amount out again and
// refuses a schedule that does not add up to the loan.
import { loanApprovalBlock, LOAN_REVIEW_STATUSES } from "./loanApprovalRules";

/** Kept by the company as profit and recovered through repayment; never sent to the wallet. */
export const LOAN_EVALUATION_FEE = 10_000;

export interface ReviewLoan {
  id: string;
  status: string;
  loan_type: string | null;
  employee_name: string;
  employee_email: string;
  loan_amount: number;
  original_loan_amount: number | null;
  total_repayable: number;
  duration_months: number;
  repayment_frequency: string | null;
  total_weeks: number | null;
  weekly_installment: number | null;
  is_topup: boolean | null;
  topup_installment_deduction: number | null;
  risk_cover_fee: number | null;
  guarantor_email: string | null;
  guarantor2_email: string | null;
}

/** What reaches the borrower's wallet: the loan less the evaluation fee and risk cover; a top-up pays only the new money less installments due within 7 days. */
export function loanDisbursement(loan: Pick<ReviewLoan, "loan_amount" | "original_loan_amount" | "is_topup" | "topup_installment_deduction" | "risk_cover_fee">): number {
  if (loan.is_topup) {
    return Math.max(0, (loan.original_loan_amount || loan.loan_amount) - LOAN_EVALUATION_FEE - Number(loan.topup_installment_deduction || 0));
  }
  return Math.max(0, loan.loan_amount - LOAN_EVALUATION_FEE - Number(loan.risk_cover_fee || 0));
}

export function loanTypeLabel(type: string | null | undefined): string {
  if (type === "business") return "Employee Business Loan";
  if (type === "long_term") return "Long-Term Loan";
  if (type === "pure_salary") return "Pure Salary Loan";
  return "Quick Loan";
}

export interface LoanReview {
  stage: string;
  canApprove: boolean;
  canReject: boolean;
  /** Why a decision is not offered, or what the loan is waiting for; null when both are offered. */
  note: string | null;
}

const same = (a: string | null | undefined, b: string) => !!a && a.trim().toLowerCase() === b;

/** What this administrator may do with this loan, or null when it is not in the review queue. */
export function loanReview(loan: ReviewLoan, who: { email: string; isAdmin: boolean }): LoanReview | null {
  if (!who.isAdmin || !LOAN_REVIEW_STATUSES.includes(loan.status)) return null;
  const stage =
    loan.status === "pending_admin"
      ? "Admin approval"
      : loan.status === "pending_guarantor"
        ? "Guarantor approval"
        : loan.status === "revision_pending_signature"
          ? "Borrower signing revised terms"
          : "Borrower answering a counter offer";
  const actor = who.email.trim().toLowerCase();
  if ([loan.employee_email, loan.guarantor_email, loan.guarantor2_email].some((email) => same(email, actor))) {
    return { stage, canApprove: false, canReject: false, note: "Another administrator must review a loan requested or guaranteed by you." };
  }
  const block = loanApprovalBlock(loan, who.email, true);
  const canReject = loan.status === "pending_admin" || loan.status === "revision_pending_signature";
  const note =
    loan.status === "pending_guarantor"
      ? "Waiting for the guarantor. It can be decided once it reaches administrator approval."
      : loan.status === "revision_pending_signature"
        ? "Waiting for the borrower to sign the revised terms. You can still reject it."
        : loan.status === "counter_offered"
          ? "Waiting for the borrower to answer the counter offer."
          : block;
  return { stage, canApprove: block === null, canReject, note };
}

export interface Installment {
  installment_number: number;
  amount_due: number;
  due_date: string;
}
export interface LoanSchedule {
  startDate: string;
  endDate: string;
  nextDeductionDate: string;
  installments: Installment[];
}

const dayOf = (date: Date) => date.toISOString().slice(0, 10);
const at = (day: string) => new Date(`${day}T00:00:00Z`);
// Calendar steps as the website takes them: a month step from the 31st runs over into the next month.
const plusMonths = (day: string, months: number) => {
  const date = at(day);
  date.setUTCMonth(date.getUTCMonth() + months);
  return dayOf(date);
};
const plusDays = (day: string, days: number) => {
  const date = at(day);
  date.setUTCDate(date.getUTCDate() + days);
  return dayOf(date);
};
const utcDay = (year: number, month: number, day: number) => dayOf(new Date(Date.UTC(year, month, day)));

/** The first payroll day (the 27th) on or after the day the loan starts. */
export function firstPayrollDay(start: string): string {
  const date = at(start);
  return utcDay(date.getUTCFullYear(), date.getUTCMonth() + (date.getUTCDate() > 27 ? 1 : 0), 27);
}

/**
 * The repayment installments for a loan approved on `today` (the Uganda calendar day).
 * `salary` is the borrower's monthly salary, used only by the Pure Salary Loan (half of it per payroll).
 */
export function loanSchedule(loan: ReviewLoan, salary: number, today: string): LoanSchedule | { problem: string } {
  const total = Number(loan.total_repayable) || 0;
  const months = Number(loan.duration_months) || 0;
  if (total <= 0 || months < 1) return { problem: "This loan has no repayment figures saved. Review it on the website." };
  const frequency = loan.repayment_frequency || "monthly";
  const installments: Installment[] = [];
  const add = (amount: number, due: string) => installments.push({ installment_number: installments.length + 1, amount_due: Math.ceil(amount), due_date: due });
  let nextDeductionDate: string;

  if (loan.loan_type === "pure_salary") {
    const half = Math.floor((Number(salary) || 0) * 0.5);
    if (half < 1) return { problem: "The borrower has no salary saved, so the payroll deductions cannot be worked out. Add the salary on the website first." };
    const firstDue = firstPayrollDay(today);
    nextDeductionDate = firstDue;
    let remaining = total;
    const take = (due: string) => {
      const amount = Math.min(half, remaining);
      add(amount, due);
      remaining -= amount;
    };
    take(firstDue);
    const first = at(firstDue);
    // A loan that starts before payday takes both halves of that month's salary: the 27th and the month's last day.
    if (at(today).getUTCDate() < 27 && remaining > 0) take(utcDay(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    for (let step = 1; remaining > 0; step += 1) take(utcDay(first.getUTCFullYear(), first.getUTCMonth() + step, 27));
  } else if (frequency === "weekly") {
    nextDeductionDate = plusDays(today, 7);
    const weeks = loan.total_weeks || months * 4;
    const weekly = loan.weekly_installment || Math.ceil(total / weeks);
    for (let week = 1; week <= weeks; week += 1) add(week === weeks ? total - weekly * (weeks - 1) : weekly, plusDays(today, week * 7));
  } else {
    nextDeductionDate = plusMonths(today, 1);
    const bullet = frequency === "bullet";
    const count = bullet ? 1 : months;
    for (let n = 1; n <= count; n += 1) add(total / count, plusMonths(today, bullet ? months : n));
  }
  return { startDate: today, endDate: plusMonths(today, months), nextDeductionDate, installments };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "27 Dec 2026" from a YYYY-MM-DD day. */
export function dayInWords(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return `${date ?? ""} ${MONTHS[(month ?? 1) - 1] ?? ""} ${year ?? ""}`;
}
const ugx = (amount: number) => Math.round(amount).toLocaleString("en-US");

/** The installment figures the borrower is told, as the website words them. */
export function installmentWords(loan: Pick<ReviewLoan, "repayment_frequency" | "total_repayable" | "total_weeks" | "duration_months">) {
  const weekly = loan.repayment_frequency === "weekly";
  const count = weekly ? loan.total_weeks || Math.ceil((loan.duration_months * 30) / 7) : loan.duration_months;
  return { amount: Math.ceil(loan.total_repayable / count), every: weekly ? "week" : "month", count };
}

/** The text the borrower gets once the loan is approved: the website's wording. */
export function loanApprovedSms(loan: ReviewLoan, disbursed: number, firstDeduction: string): string {
  const words = installmentWords(loan);
  const repayment = `Repayment: UGX ${ugx(words.amount)}/${words.every} for ${words.count} ${words.every}(s). First deduction: ${dayInWords(firstDeduction)}. Total repayable: UGX ${ugx(loan.total_repayable)}. - Great Agro Coffee`;
  return loan.is_topup
    ? `Dear ${loan.employee_name}, your loan TOP-UP has been approved! Additional UGX ${ugx(disbursed)} disbursed to your wallet. New total loan: UGX ${ugx(loan.loan_amount)}. ${repayment}`
    : `Dear ${loan.employee_name}, your loan of UGX ${ugx(loan.loan_amount)} has been approved and disbursed to your wallet. ${repayment}`;
}

/** The text the borrower gets when the loan is declined: the website's wording. */
export function loanRejectedSms(loan: Pick<ReviewLoan, "employee_name" | "loan_amount">, reason: string): string {
  return `Dear ${loan.employee_name}, your loan request of UGX ${ugx(loan.loan_amount)} has been declined. Reason: ${reason || "Not specified"}.`;
}
