import { z } from "zod/v4";

const Uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
// The products list every installed version of the app reads: it never gains a value.
const ProductKind = z.enum(["quick", "long_term", "pure_salary"]);
// What a request may be for. The business loan is offered through its own field of the desk.
const LoanKind = z.enum(["quick", "long_term", "pure_salary", "business"]);
const Frequency = z.enum(["weekly", "monthly", "bullet"]);
const Amount = z.number().int().positive().max(100_000_000);
const Months = z.number().int().min(1).max(12);

// ---- Asking for a loan from the phone ----

export const LoanRequestDeskOutput = z.object({
  // Why a new loan cannot be asked for now (overdue loan, a request already waiting), or null.
  closed: z.string().nullable(),
  // The saved name the borrower types to sign.
  borrowerName: z.string(),
  evaluationFee: z.number(),
  // Half the monthly salary: what a salary loan takes each month. Zero when no salary is saved.
  salaryLoanMonthly: z.number(),
  products: z.array(
    z.object({
      kind: ProductKind,
      label: z.string(),
      monthlyRate: z.number(),
      // The most interest ever charged, as a percentage of the loan.
      maxRate: z.number(),
      maxMonths: z.number(),
      frequencies: z.array(z.object({ value: Frequency, label: z.string() })),
      needsGuarantor: z.boolean(),
    }),
  ),
  // Colleagues who can be asked to guarantee; the caller is left out.
  guarantors: z.array(z.object({ id: z.string(), name: z.string() })),
  // The Employee Business Loan: asked for with kind "business" and two different guarantors.
  business: z
    .object({
      label: z.string(),
      monthlyRate: z.number(),
      maxRate: z.number(),
      maxMonths: z.number(),
      minAmount: z.number(),
      frequencies: z.array(z.object({ value: Frequency, label: z.string() })),
      guarantorsNeeded: z.number(),
    })
    .optional(),
});

// guarantorIds: both guarantors of a business loan, which is evaluated against them.
export const LoanEvaluationInput = z.object({ kind: LoanKind, amount: Amount, months: Months, guarantorIds: z.array(Uuid).max(2).optional() });

const Evaluation = z.object({
  id: z.string(),
  // approve, top_up or deny.
  decision: z.string(),
  verdict: z.string(),
  maxLimit: z.number(),
  recommended: z.number(),
  riskScore: z.number().nullable(),
  // Risk cover cut from the payout at this score, as a percentage.
  riskCoverPercent: z.number(),
  factors: z.array(z.string()),
  validUntil: z.string(),
});

export const LoanEvaluationOutput = z.object({ ok: z.boolean(), message: z.string(), evaluation: Evaluation.nullable() });

const Ask = { kind: LoanKind, amount: Amount, months: Months, frequency: Frequency, guarantorId: Uuid.optional(), guarantor2Id: Uuid.optional(), evaluationId: Uuid };

export const LoanTermsInput = z.object(Ask);

export const LoanTermsOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  terms: z
    .object({
      product: z.string(),
      requested: z.number(),
      evaluationFee: z.number(),
      riskCoverFee: z.number(),
      // What reaches the wallet once approved.
      payout: z.number(),
      // Requested plus the evaluation fee: what interest is charged on.
      principal: z.number(),
      monthlyRate: z.number(),
      interest: z.number(),
      totalRepayable: z.number(),
      installments: z.number(),
      installment: z.number(),
      repayment: z.string(),
      firstDue: z.string(),
      guarantor: z.string().nullable(),
      // The second guarantor of a business loan.
      guarantor2: z.string().nullable().optional(),
      borrowerName: z.string(),
      version: z.string(),
      sections: z.array(z.object({ title: z.string(), body: z.string() })),
      // The three statements the borrower agrees to before signing.
      agreements: z.array(z.string()),
    })
    .nullable(),
});

export const LoanSubmitInput = z.object({
  ...Ask,
  // The borrower's saved name, typed in full.
  signature: z.string().trim().min(1).max(120),
  // The total repayable the borrower saw; a different figure now means the terms must be read again.
  seenTotal: z.number(),
  // All three statements were ticked.
  agreed: z.literal(true),
});

export const LoanSubmitOutput = z.object({ ok: z.boolean(), message: z.string() });

// ---- Repaying a loan from the wallet ----

export const LoanRepaymentDeskInput = z.object({ loanId: Uuid });

export const LoanRepaymentDeskOutput = z.object({
  ok: z.boolean(),
  // Why this loan cannot be repaid here, when ok is false.
  message: z.string(),
  // What closes the loan today, worked out by the server.
  payoff: z.number(),
  // What the schedule still shows as owed.
  remaining: z.number(),
  // Own wallet money free for this payment; overdraft, locked money and money promised to a waiting withdrawal are left out.
  walletAvailable: z.number(),
  minimum: z.number(),
});

export const LoanRepaymentInput = z.object({
  loanId: Uuid,
  amount: Amount,
  // One per filled-in form, so a payment repeated by a retry is recognised instead of taken twice.
  reference: z.string().regex(/^LOANREPAY-WALLET-[0-9a-f]{8}-[0-9]{13}-[0-9A-Za-z]{4,8}$/),
  // The payoff the borrower was shown; a different figure now means nothing is taken.
  seenPayoff: z.number().int().nonnegative(),
});

export const LoanRepaymentOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  // True when this payment closed the loan.
  closed: z.boolean(),
  // The payoff as it stands now, when the payment was refused because the figure changed; otherwise null.
  payoff: z.number().nullable(),
});
