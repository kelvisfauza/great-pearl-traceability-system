// The rules and figures of a new staff loan request, as the website's request form applies them. The phone's
// server uses these so a loan asked for on the phone is priced and checked exactly like one asked for on the
// website. Rates and limits per product come from loanMath; the risk cover tiers from loanRiskCover.
import { LOAN_TYPE_CONFIG, getCappedInterest, getGuarantorsRequired, getLoanSchedule } from "./loanMath";
import type { LoanType, RepaymentFrequency } from "./loanMath";
import { riskCoverFee, riskCoverRate } from "./loanRiskCover";

/** The evaluation fee, added to the loan itself. */
export const LOAN_EVALUATION_FEE = 10_000;

/** Products the phone has always offered; installed versions of the app list exactly these. */
export const PHONE_LOAN_TYPES = ["quick", "long_term", "pure_salary"] as const;
export type PhoneLoanType = (typeof PHONE_LOAN_TYPES)[number];
/** Everything that can be asked for on the phone: the above and the business loan with its two guarantors. */
export type PhoneAskType = PhoneLoanType | "business";

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;

export interface LoanAsk {
  type: LoanType;
  /** What the borrower asks to receive, before the evaluation fee is added. */
  requested: number;
  months: number;
  frequency: RepaymentFrequency;
  /** Monthly salary; only the salary loan uses it. */
  salary: number;
  riskScore: number | null;
}

export interface LoanFigures {
  requested: number;
  evaluationFee: number;
  /** Requested plus the evaluation fee: the amount interest is charged on. */
  principal: number;
  riskCoverRate: number;
  /** Cut from the payout, not added to the loan. */
  riskCoverFee: number;
  /** What reaches the borrower's wallet. */
  payout: number;
  monthlyRate: number;
  dailyRate: number;
  maxRate: number;
  frequency: RepaymentFrequency;
  interest: number;
  totalRepayable: number;
  installments: number;
  installment: number;
  totalWeeks: number;
}

export function loanFigures(ask: LoanAsk): LoanFigures {
  const config = LOAN_TYPE_CONFIG[ask.type];
  const salaryLoan = ask.type === "pure_salary";
  const frequency: RepaymentFrequency = salaryLoan ? "monthly" : ask.frequency;
  const principal = ask.requested + LOAN_EVALUATION_FEE;
  const { totalWeeks } = getLoanSchedule(ask.months);
  const interest = salaryLoan
    ? principal * (config.monthlyRate / 100) * ask.months
    : frequency === "bullet"
      ? principal * 0.35
      : getCappedInterest(principal, config.monthlyRate, ask.months, config.maxRate);
  const totalRepayable = Math.ceil(principal + interest);
  const halfSalary = Math.floor(ask.salary * 0.5);
  const installments = salaryLoan ? (halfSalary > 0 ? Math.ceil(totalRepayable / halfSalary) : ask.months) : frequency === "bullet" ? 1 : frequency === "monthly" ? ask.months : totalWeeks;
  const installment = salaryLoan ? halfSalary : installments > 0 ? Math.ceil(totalRepayable / installments) : 0;
  const cover = riskCoverFee(ask.requested, ask.riskScore);
  return {
    requested: ask.requested,
    evaluationFee: LOAN_EVALUATION_FEE,
    principal,
    riskCoverRate: riskCoverRate(ask.riskScore),
    riskCoverFee: cover,
    payout: ask.requested - cover,
    monthlyRate: config.monthlyRate,
    dailyRate: config.monthlyRate / 30,
    maxRate: config.maxRate,
    frequency,
    interest,
    totalRepayable,
    installments,
    installment,
    totalWeeks,
  };
}

/** Why the amount, length or repayment choice cannot be asked for, before any evaluation. */
export function loanShapeProblem(ask: Pick<LoanAsk, "type" | "requested" | "months" | "frequency" | "salary">): string | null {
  const config = LOAN_TYPE_CONFIG[ask.type];
  if (!Number.isInteger(ask.requested) || ask.requested <= 0) return "Enter the amount in whole shillings.";
  if (!Number.isInteger(ask.months) || ask.months <= 0) return "Choose how many months the loan runs.";
  if (config.minAmount && ask.requested < config.minAmount) return `${config.label} has a minimum of ${money(config.minAmount)}.`;
  if (config.maxMonths && ask.months > config.maxMonths) return `${config.label} is limited to ${config.maxMonths} months.`;
  if (ask.type !== "pure_salary" && !config.frequencies.includes(ask.frequency)) return `Choose how the ${config.label} is repaid.`;
  if (ask.type === "pure_salary") {
    if (ask.salary <= 0) return "A monthly salary is required for a Pure Salary Loan.";
    const cap = Math.floor(ask.salary * 0.5) * ask.months;
    if (ask.requested > cap) return `The most you can ask for is ${money(cap)} (half of your salary for ${ask.months} month${ask.months === 1 ? "" : "s"}).`;
  }
  return null;
}

export interface LoanEvaluation {
  decision: string;
  maxLimit: number;
  recommended: number;
  validUntil: string;
}

/** Why this evaluation does not allow the request, or null. */
export function loanEvaluationProblem(ask: Pick<LoanAsk, "type" | "requested">, evaluation: LoanEvaluation | null, now: Date): string | null {
  if (!evaluation) return "Run the loan evaluation first.";
  if (evaluation.decision === "deny") return "The evaluation did not allow a loan now, so this request cannot be sent.";
  if (!(new Date(evaluation.validUntil).getTime() > now.getTime())) return "Your evaluation has expired. Please run a new one.";
  if (ask.type === "pure_salary") return null;
  const limit = evaluation.maxLimit || evaluation.recommended;
  return ask.requested > limit + 1 ? `Your evaluated maximum is ${money(limit)}. You can ask for any amount up to this.` : null;
}

export interface OwnLoan {
  status: string;
  defaulted: boolean;
}

const WAITING = ["pending_guarantor", "pending_admin", "approved", "disbursed", "counter_offered", "revision_pending_signature"];

/** Why this person cannot ask for a new loan now, from their saved loans, or null. */
export function loanBlocker(loans: OwnLoan[]): string | null {
  if (loans.some((loan) => loan.defaulted)) return "You have an overdue loan. Clear what you owe before asking for a new loan.";
  if (loans.some((loan) => WAITING.includes(loan.status))) return "You already have a loan request waiting. Wait for it to be decided before asking for another.";
  if (loans.some((loan) => loan.status === "guarantor_declined")) return "Your guarantor declined an earlier request. Choose a new guarantor for that request on the website instead of starting a new one.";
  return null;
}

export const guarantorsNeeded = (type: LoanType) => getGuarantorsRequired(type);

/** When the first repayment falls due, as the website's terms state it. */
export function firstRepaymentDate(from: Date, frequency: RepaymentFrequency): Date {
  const due = new Date(from);
  if (frequency === "weekly") due.setDate(due.getDate() + 7);
  else due.setMonth(due.getMonth() + 1);
  return due;
}

export const frequencyLabel = (frequency: RepaymentFrequency) => (frequency === "bullet" ? "Bullet (one final payment)" : frequency === "weekly" ? "Weekly" : "Monthly");

/** The electronic signature is the borrower's saved name, typed in full. */
export const signatureMatches = (signature: string, name: string) => signature.trim().toLowerCase() === name.trim().toLowerCase() && name.trim() !== "";

/**
 * Guarantors go into an evaluation for an Admin, HR or Finance review, and for a borrower's own business loan,
 * which is assessed against both guarantors; the service then withholds their finances from the borrower's report.
 */
export const evaluationGuarantorEmails = (reviewer: boolean, emails: (string | null | undefined)[], type?: LoanType): string[] =>
  reviewer || type === "business" ? emails.filter((email): email is string => Boolean(email)) : [];
