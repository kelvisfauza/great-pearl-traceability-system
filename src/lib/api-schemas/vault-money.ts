import { z } from "zod/v4";

const Amount = z.number().int().positive().max(100_000_000);
const Phone = z.string().trim().min(9).max(20);

export const WithdrawalDeskInput = z.object({
  // When given, the answer carries the service charge and any problem for this amount.
  amount: Amount.optional(),
});

export const WithdrawalDeskOutput = z.object({
  // The most that can leave the wallet now, the service charge included.
  available: z.number(),
  minimum: z.number(),
  // The mobile money number saved on the person's profile, offered as a start.
  phone: z.string().nullable(),
  // Why no withdrawal can be requested now (paused, Sunday, frozen wallet), or null.
  closed: z.string().nullable(),
  // A note about locked wallet money, or null.
  lockedNote: z.string().nullable(),
  quote: z.object({ charge: z.number(), total: z.number(), problem: z.string().nullable() }).nullable(),
});

export const WithdrawalCodeInput = z.object({
  amount: Amount,
  phone: Phone,
  // True when the first code did not arrive: the new one goes by text and email instead of WhatsApp.
  again: z.boolean().optional(),
});

export const WithdrawalCodeOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  charge: z.number(),
  total: z.number(),
});

export const WithdrawalRequestInput = z.object({
  amount: Amount,
  phone: Phone,
  // The 5-digit code sent to the person. Left out when the phone confirmed with its fingerprint or face.
  code: z.string().regex(/^[0-9]{5}$/).optional(),
  // True when the person confirmed with the fingerprint or face registered on their phone, in place of a code.
  confirmedOnPhone: z.boolean().optional(),
});

export const WithdrawalRequestOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  reference: z.string().nullable(),
  // True when the code was accepted and is now spent, so a new one is needed to try again.
  codeUsed: z.boolean(),
});

export const DepositInput = z.object({ amount: Amount, phone: Phone });

export const DepositOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  // The deposit's reference, to ask about its progress; null when no payment prompt was sent.
  reference: z.string().nullable(),
});

export const DepositCheckInput = z.object({ reference: z.string().regex(/^DEP-[0-9]{10,16}-[0-9a-z]{4,12}$/) });

export const DepositCheckOutput = z.object({ status: z.enum(["pending", "completed", "failed"]) });
