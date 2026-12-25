import { z } from "zod/v4";

const Stamp = z.iso.datetime({ offset: true });
// A calendar day in Uganda, YYYY-MM-DD.
const Day = z.string();

export const LoanTrackerOutput = z.object({
  // True for the Super Admin, who alone may waive penalties.
  canWaive: z.boolean(),
  summary: z.object({ loans: z.number(), owed: z.number(), penalties: z.number(), overdue: z.number(), overdueAmount: z.number(), dueThisWeek: z.number() }),
  loans: z.array(
    z.object({
      id: z.uuid(),
      borrower: z.string(),
      type: z.string(),
      owed: z.number(),
      penalty: z.number(),
      // The earliest installment still to pay; null when none is scheduled.
      nextDue: Day.nullable(),
      nextAmount: z.number(),
      // How many installments are already late.
      overdue: z.number(),
    }),
  ),
  // Installments still to pay across every active loan, earliest first.
  upcoming: z.array(z.object({ id: z.string(), loanId: z.uuid(), borrower: z.string(), installment: z.number(), dueDate: Day, amount: z.number(), overdue: z.boolean() })),
  // The newest installments paid.
  repayments: z.array(z.object({ id: z.string(), loanId: z.uuid(), borrower: z.string(), installment: z.number(), amount: z.number(), paidDate: Day, source: z.string() })),
});

export const LoanIdInput = z.object({ id: z.uuid() });
export const LoanTrackerLoanOutput = z.object({
  id: z.uuid(),
  borrower: z.string(),
  phone: z.string(),
  type: z.string(),
  loanAmount: z.number(),
  totalRepayable: z.number(),
  paid: z.number(),
  owed: z.number(),
  // What closes the loan if paid today; no request may ask for more.
  payoff: z.number(),
  penalty: z.number(),
  // The penalty still owed, which is the most that can be waived.
  waivable: z.number(),
  // The borrower's own wallet money a repayment could use.
  walletAvailable: z.number(),
  // The administrator's own loan: they can look, but not act on it.
  ownLoan: z.boolean(),
  canWaive: z.boolean(),
  startDate: Day.nullable(),
  installments: z.array(z.object({ number: z.number(), dueDate: Day, amount: z.number(), paid: z.number(), status: z.string(), penalty: z.number(), overdue: z.boolean() })),
  // A wallet repayment waiting for the borrower's approval.
  request: z.object({ id: z.uuid(), amount: z.number(), by: z.string(), at: Stamp, expiresAt: Stamp }).nullable(),
  // A mobile-money prompt sent a short while ago that may still be on the person's phone.
  collecting: z.object({ amount: z.number(), phone: z.string(), at: Stamp }).nullable(),
  waivers: z.array(z.object({ amount: z.number(), reason: z.string(), by: z.string(), at: Stamp })),
});

export const LoanActionOutput = z.object({ ok: z.boolean(), message: z.string() });
export const RequestWalletRepaymentInput = z.object({ loanId: z.uuid(), amount: z.number().int().positive() });
export const WaivePenaltyInput = z.object({ loanId: z.uuid(), amount: z.number().int().positive(), reason: z.string().trim().min(5).max(300) });
// phone: another number to collect from; left out, the borrower's saved number is used.
export const CollectByPhoneInput = z.object({ loanId: z.uuid(), amount: z.number().int().positive(), phone: z.string().trim().max(20).optional() });

// ---- The borrower's side: repayments an administrator asked them to approve ----

export const MyRepaymentRequestsOutput = z.object({
  requests: z.array(
    z.object({
      id: z.uuid(),
      // What approving takes from the wallet: the amount asked for, never more than is owed today.
      amount: z.number(),
      by: z.string(),
      at: Stamp,
      expiresAt: Stamp,
      owed: z.number(),
      walletAvailable: z.number(),
    }),
  ),
});
export const DecideRepaymentRequestInput = z.object({ id: z.uuid(), approve: z.boolean(), seenAmount: z.number() });
// needsVault: approving takes wallet money, so the vault must be open with the PIN first.
export const DecideRepaymentRequestOutput = z.object({ ok: z.boolean(), message: z.string(), amount: z.number().nullable(), remaining: z.number().nullable(), needsVault: z.boolean().optional() });
