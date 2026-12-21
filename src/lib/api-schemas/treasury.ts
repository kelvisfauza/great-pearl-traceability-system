import { z } from "zod/v4";

export const TreasuryDeskOutput = z.object({
  canAct: z.boolean(),
  canSeeMovements: z.boolean(),
  canSeeStatements: z.boolean().optional(),
  accountTotal: z.number(),
  yoBalance: z.number(),
  yoSyncedAt: z.iso.datetime({ offset: true }).nullable(),
  gosenteBalance: z.number(),
  bankBalance: z.number(),
  difference: z.number(),
  accounts: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      description: z.string().nullable(),
      balance: z.number(),
      alertLevel: z.number(),
      low: z.boolean(),
      fundable: z.boolean(),
    }),
  ),
  alerts: z.array(z.object({ id: z.string(), account: z.string(), message: z.string(), at: z.iso.datetime({ offset: true }) })),
});

export const TreasuryMovementsInput = z.object({ account: z.string().trim().min(1).max(60) });
export const TreasuryMovementsOutput = z.object({
  account: z.string(),
  movements: z.array(
    z.object({
      id: z.string(),
      moneyIn: z.boolean(),
      amount: z.number(),
      balanceAfter: z.number(),
      description: z.string(),
      reference: z.string().nullable(),
      person: z.string().nullable(),
      otherAccount: z.string().nullable(),
      details: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
      at: z.iso.datetime({ offset: true }),
    }),
  ),
});

export const TreasuryFundInput = z.object({
  account: z.string().trim().min(1).max(60),
  amount: z.number().int().positive().max(10_000_000_000),
  channel: z.enum(["yo_payments", "gosente", "cash", "bank"]),
  note: z.string().trim().max(300).optional(),
});
export const TreasuryMoveInput = z.object({
  from: z.string().trim().min(1).max(60),
  to: z.string().trim().min(1).max(60),
  amount: z.number().int().positive().max(10_000_000_000),
  note: z.string().trim().max(300).optional(),
});
export const TreasuryActionOutput = z.object({ ok: z.boolean(), message: z.string() });

const Detail = z.object({ label: z.string(), value: z.string() });

export const TreasuryStaffOutput = z.object({
  staff: z.array(z.object({ id: z.string(), name: z.string(), department: z.string().nullable(), walletAccount: z.string().nullable(), blocked: z.boolean() })),
});
export const TreasuryStatementInput = z.object({ staff: z.string().trim().min(1).max(60), skip: z.number().int().min(0).max(100_000).optional() });
export const TreasuryStatementOutput = z.object({
  name: z.string(),
  department: z.string().nullable(),
  walletAccount: z.string().nullable(),
  blocked: z.boolean(),
  balance: z.number(),
  moneyIn: z.number(),
  moneyOut: z.number(),
  count: z.number(),
  more: z.boolean(),
  lines: z.array(
    z.object({
      id: z.string(),
      at: z.iso.datetime({ offset: true }),
      title: z.string(),
      type: z.string(),
      moneyIn: z.boolean(),
      amount: z.number(),
      balanceAfter: z.number(),
      reference: z.string().nullable(),
      details: z.array(Detail),
    }),
  ),
});
