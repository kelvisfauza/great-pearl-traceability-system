import { z } from "zod/v4";

export const ChristmasGiftsOutput = z.object({
  // Administrators assess; an authorized Finance processor approves or rejects. Both false for other staff.
  canAssess: z.boolean(),
  canDecide: z.boolean(),
  // The caller's own gift, in words; the amount only once it has been opened.
  myGift: z.object({ state: z.string(), amount: z.number().nullable() }).nullable(),
  awards: z.array(
    z.object({
      id: z.uuid(),
      employee: z.string(),
      score: z.number(),
      amount: z.number(),
      evidence: z.string(),
      assessedBy: z.string(),
      state: z.string(),
      waiting: z.boolean(),
      // Whether this caller may approve or reject it, and the reason when they may not.
      canDecide: z.boolean(),
      whyNot: z.string().nullable(),
      reference: z.string().nullable(),
    }),
  ),
  // Earlier saved vouchers, for review only; null for staff the voucher records refuse.
  vouchers: z
    .array(
      z.object({
        id: z.string(),
        employeeId: z.string(),
        employee: z.string(),
        rank: z.number(),
        score: z.number(),
        amount: z.number(),
        assessed: z.boolean(),
        canAssess: z.boolean(),
      }),
    )
    .nullable(),
  // Active staff this caller may still assess.
  staff: z.array(z.object({ id: z.uuid(), name: z.string() })),
});

export const AssessGiftInput = z.object({
  employeeId: z.uuid(),
  score: z.number().min(0).max(100),
  evidence: z.string().trim().min(1).max(5000),
  // The gift amount the person saw before sending; the save is refused when it no longer matches.
  seenAmount: z.number().int().min(0),
});

export const DecideGiftInput = z.object({
  awardId: z.uuid(),
  decision: z.enum(["approve", "reject"]),
  seenAmount: z.number().int().min(0),
});

export const GiftActionOutput = z.object({ ok: z.boolean(), message: z.string() });
