import { z } from "zod/v4";

export const TreasuryDeskOutput = z.object({
  canAct: z.boolean(),
  canSeeMovements: z.boolean(),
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
