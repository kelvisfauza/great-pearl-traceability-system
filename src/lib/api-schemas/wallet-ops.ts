import { z } from "zod/v4";

const Stamp = z.iso.datetime({ offset: true });

const WalletOp = z.object({
  id: z.uuid(),
  // credit, debit, transfer or withdraw.
  kind: z.string(),
  person: z.string(),
  amount: z.number(),
  // The service charge a withdrawal adds.
  fee: z.number(),
  reason: z.string(),
  // Who or where the money goes on a transfer or a withdrawal.
  to: z.string().nullable(),
  // pending, awaiting_finance, completed, rejected, failed, uncertain, cancelled or approved.
  status: z.string(),
  by: z.string(),
  at: Stamp,
  // What the signed-in administrator may do with it.
  canApprove: z.boolean(),
  canEnterCode: z.boolean(),
  canReject: z.boolean(),
  note: z.string().nullable(),
});

export const WalletOpsOutput = z.object({
  // True for the Super Admin, who may run an operation at once.
  canRunNow: z.boolean(),
  staff: z.array(z.object({ id: z.string(), name: z.string(), walletAccount: z.string().nullable(), phone: z.string().nullable(), me: z.boolean() })),
  waiting: z.array(WalletOp),
  recent: z.array(WalletOp),
});

export const CreateWalletOpInput = z.object({
  staffId: z.string().trim().min(1).max(60),
  kind: z.enum(["credit", "debit", "transfer", "withdraw"]),
  amount: z.number().int().positive().max(100_000_000),
  reason: z.string().trim().min(3).max(300),
  // transfer: who receives the money.
  toStaffId: z.string().trim().min(1).max(60).optional(),
  // withdraw: to the person's saved mobile money number, or handed over in cash.
  payout: z.enum(["mobile", "cash"]).optional(),
  allowOverdraft: z.boolean().optional(),
  confirm: z.enum(["now", "second_admin", "owner_code"]),
});

// state: done, waiting (saved, another step follows), unknown (do not repeat) or refused.
export const WalletOpResult = z.object({ ok: z.boolean(), state: z.string(), message: z.string() });

export const DecideWalletOpInput = z.object({
  id: z.uuid(),
  decision: z.enum(["approve", "code", "reject"]),
  code: z.string().trim().max(8).optional(),
  reason: z.string().trim().max(300).optional(),
});
