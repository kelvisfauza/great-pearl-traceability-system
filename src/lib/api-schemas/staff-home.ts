import { z } from "zod/v4";

const timestamp = z.iso.datetime({ offset: true });

export const StaffHomeOutput = z.object({
  staff: z.object({ name: z.string(), department: z.string().nullable(), photo: z.string().nullable().optional() }),
  // What the next look at the balance costs; the first look each day is free.
  balanceCheck: z.object({ nextFee: z.number(), shownToday: z.boolean() }),
  // Queues waiting for this person's decision; empty for staff who approve nothing.
  approvalQueues: z.array(z.object({ key: z.string(), label: z.string(), count: z.number() })),
  // This person's own requests that are still in progress, newest first.
  myRequests: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      amount: z.number().nullable(),
      stage: z.string(),
      createdAt: timestamp,
      // True for a withdrawal, whose stages the phone can open.
      withdrawal: z.boolean().optional(),
    }),
  ),
  // Christmas gifts this person may decide and saved vouchers they may still assess; null for staff who manage neither.
  christmasGifts: z.object({ waiting: z.number(), toAssess: z.number() }).nullable().optional(),
});

export const WalletOutput = z.object({
  balance: z.number(),
  pendingWithdrawals: z.number(),
  available: z.number(),
  // What this look cost: 0 when it was free or when the balance was only refreshed.
  feeCharged: z.number(),
  transactions: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      amount: z.number(),
      createdAt: timestamp,
    }),
  ),
});
