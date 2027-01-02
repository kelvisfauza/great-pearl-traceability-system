import { z } from "zod/v4";

const timestamp = z.iso.datetime({ offset: true });

export const ApprovalItem = z.object({
  // Opaque handle the phone sends back with a decision.
  ref: z.string(),
  title: z.string(),
  type: z.string(),
  requestedBy: z.string(),
  department: z.string().nullable(),
  amount: z.number().nullable(),
  description: z.string().nullable(),
  // Where it is waiting, in words: "Admin approval", "Finance", "Deletion request".
  stage: z.string(),
  submittedAt: timestamp.nullable(),
  // The saved version this was read at; a decision is refused when the request changed since.
  version: z.string().nullable(),
  canApprove: z.boolean(),
  canReject: z.boolean(),
  // Why a decision is not offered here; null when both are.
  note: z.string().nullable(),
  // Approving cannot be undone (a record is removed), so the phone asks once more.
  approveIsPermanent: z.boolean(),
  // The words on the approve button: "Approve", "Approve and pay", "Pay" or "Approve leave".
  approveLabel: z.string(),
  // Set when approving releases a payment: the phone then asks how to pay first.
  pay: z
    .object({
      recipient: z.string(),
      // The saved mobile money number, or null when there is none to pay to.
      phone: z.string().nullable(),
      // Whether the reference printed on the paper request must be entered.
      needsRef: z.boolean(),
      // The ways this one may be paid, when not all three are open (a paper meal form fixes cash or mobile money).
      methods: z.array(z.enum(["gosente", "yo", "cash"])).optional(),
      // False when the number cannot be changed here (a paper meal form is paid to its recorded number).
      canChangePhone: z.boolean().default(true),
    })
    .nullable(),
  // Set when Finance may pay this in parts: what is paid so far and the ways a part may be paid
  // ("yo", "gosentepay", "cash", "bank"). The phone sends `balance` back with a part payment.
  part: z.object({ total: z.number(), paid: z.number(), balance: z.number(), methods: z.array(z.string()) }).nullable().default(null),
  // Set for a loan request: approving puts this amount in the borrower's wallet at once, so the phone
  // shows it and asks once more, then sends it back with the decision.
  loan: z.object({ receives: z.number(), borrower: z.string() }).nullable().default(null),
  // Words the phone shows before the approval is sent, with a second tap to confirm: set when approving sets
  // something off at once that cannot be taken back, such as texting new prices to every supplier.
  confirm: z.string().nullable().default(null),
  // Set for a withdrawal that may be approved or paid at a lower amount: the least it may be lowered to and
  // the amount asked for. The rest stays in the person's wallet.
  reduce: z.object({ min: z.number(), full: z.number() }).nullable().default(null),
  facts: z.array(z.object({ label: z.string(), value: z.string() })),
});

export const PendingApprovalsOutput = z.object({ items: z.array(ApprovalItem) });

export const DecideApprovalInput = z.object({
  ref: z.string().min(1).max(100),
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(500).optional(),
  version: z.string().max(64).nullable().optional(),
  // For a decision that releases a payment.
  provider: z.enum(["gosente", "yo", "cash"]).optional(),
  documentRef: z.string().trim().max(60).optional(),
  // For a cash payment: whether the cash was drawn from the bank or is separate office cash.
  cashSource: z.enum(["bank", "office"]).optional(),
  // A mobile money number Finance typed in place of the saved one; the change is recorded with their name.
  phone: z.string().trim().max(20).optional(),
  // For a loan approval: the amount the approver was shown going to the wallet.
  shownAmount: z.number().int().nonnegative().max(1_000_000_000).optional(),
  // For a withdrawal approved or paid at less than was asked for; the rest stays in the wallet.
  payAmount: z.number().int().positive().max(1_000_000_000).optional(),
});

export const DecideApprovalOutput = z.object({
  // False when the existing rules refused the decision; message then says why.
  ok: z.boolean(),
  message: z.string(),
});

export const PartPaymentInput = z.object({
  // The request's ref from the approvals list, or "tracked:<id>" for a payment on the Payment Tracker.
  ref: z.string().min(1).max(100),
  amount: z.number().int().positive().max(1_000_000_000),
  method: z.enum(["yo", "gosentepay", "cash", "bank"]),
  reference: z.string().trim().max(120).optional(),
  // A mobile money number Finance typed in place of the saved one, for a part that is sent now.
  phone: z.string().trim().max(20).optional(),
  // The balance the person was shown; a payment recorded since then is looked at again first.
  shownBalance: z.number().int().nonnegative().max(1_000_000_000),
});

// state: done, unknown (do not repeat; check the tracker) or refused (nothing was paid; message says why).
export const PartPaymentOutput = z.object({ ok: z.boolean(), state: z.string(), message: z.string() });
