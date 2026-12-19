import { z } from "zod/v4";

const Amount = z.number().int().positive().max(100_000_000);
const Uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

// ---- Sending money to a fellow employee ----

const SendQuote = z.object({
  fromWallet: z.number(),
  fromOverdraft: z.number(),
  // The overdraft access fee, charged on top of the amount sent.
  fee: z.number(),
  owedAfter: z.number(),
  problem: z.string().nullable(),
});

export const SendDeskInput = z.object({ amount: Amount.optional() });

export const SendDeskOutput = z.object({
  // Own wallet money that can be sent now.
  ownMoney: z.number(),
  // Overdraft that can still be drawn for a transfer, its fee already allowed for.
  overdraft: z.number(),
  minimum: z.number(),
  // Why nothing can be sent now (frozen wallet), or null.
  closed: z.string().nullable(),
  // A note shown above the form (paused-mode cap, locked money), or null.
  note: z.string().nullable(),
  quote: SendQuote.nullable(),
});

export const SendRecipientsOutput = z.object({
  recipients: z.array(z.object({ id: z.string(), name: z.string(), account: z.string() })),
});

export const SendMoneyInput = z.object({
  recipientId: Uuid,
  amount: Amount,
  // Made once per filled-in form by the phone, so a send repeated by a retry can be recognised.
  reference: z.string().regex(/^SEND-[0-9]{13}-[A-Z0-9]{4,8}$/),
  // True once the person has agreed to draw the shortfall from overdraft with its fee.
  useOverdraft: z.boolean(),
});

export const SendMoneyOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  reference: z.string().nullable(),
  // True when the transfer needs the overdraft and the person has not agreed yet; the quote says how much.
  needsOverdraft: z.boolean(),
  quote: SendQuote.nullable(),
});

// ---- Salary advance ----

export const AdvanceDeskOutput = z.object({
  active: z.object({ id: z.string(), original: z.number(), owed: z.number(), since: z.string() }).nullable(),
  pending: z.object({ amount: z.number(), requestedAt: z.string() }).nullable(),
  maximum: z.number(),
  // The access fee as a share of the advance, e.g. 0.04.
  feeRate: z.number(),
  // The most that can be repaid from the wallet's own money now.
  payable: z.number(),
});

export const AdvanceRequestInput = z.object({ amount: Amount, reason: z.string().trim().min(1).max(300) });
export const AdvanceRepayInput = z.object({ advanceId: Uuid, amount: Amount });
export const ServiceSavedOutput = z.object({ ok: z.boolean(), message: z.string() });

// ---- Overdraft ----

export const OverdraftDeskOutput = z.object({
  // The limit the system set for this month, or null when none has been worked out.
  offered: z.object({ period: z.string(), limit: z.number() }).nullable(),
  account: z
    .object({
      limit: z.number(),
      owed: z.number(),
      available: z.number(),
      frozen: z.boolean(),
      daysOwing: z.number(),
      charges: z.number(),
    })
    .nullable(),
  activity: z.array(z.object({ id: z.string(), kind: z.string(), amount: z.number(), owedAfter: z.number(), at: z.string() })),
});

export const OverdraftChangeInput = z.object({ action: z.enum(["activate", "close"]) });

// ---- Loans (view only) ----

const Installment = z.object({ number: z.number(), due: z.string(), amountDue: z.number(), amountPaid: z.number(), state: z.string() });

export const MyLoansOutput = z.object({
  loans: z.array(
    z.object({
      id: z.string(),
      kind: z.string(),
      amount: z.number(),
      totalRepayable: z.number(),
      paid: z.number(),
      remaining: z.number(),
      state: z.string(),
      stateLabel: z.string(),
      // True while money is still owed on it.
      open: z.boolean(),
      requestedAt: z.string(),
      guarantor: z.string().nullable(),
      nextDue: z.object({ due: z.string(), amount: z.number() }).nullable(),
      overdue: z.number(),
      installments: z.array(Installment),
    }),
  ),
  guaranteeing: z.array(z.object({ id: z.string(), borrower: z.string(), amount: z.number(), remaining: z.number(), stateLabel: z.string() })),
  // Where requesting, repaying and guarantor replies are done.
  website: z.string(),
});
