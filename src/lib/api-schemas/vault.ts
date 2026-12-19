import { z } from "zod/v4";

const timestamp = z.iso.datetime({ offset: true });
// Six digits, as the website's vault gate takes them.
const Pin = z.string().regex(/^[0-9]{6}$/);

export const VaultOutput = z.object({
  hasPin: z.boolean(),
  // Set while too many wrong tries keep the vault shut.
  lockedUntil: timestamp.nullable(),
  // The right PIN was entered recently enough for the server; the phone also needs its own recent entry.
  serverUnlocked: z.boolean(),
  // What the next look at the balance costs; the first look each day is free.
  balanceCheck: z.object({ nextFee: z.number(), shownToday: z.boolean() }),
  // The website screens for the money services the phone does not have yet.
  links: z.object({ loans: z.string(), overdraft: z.string() }),
});

export const OpenVaultInput = z.object({ pin: Pin });

export const SetVaultPinInput = z.object({
  pin: Pin,
  // Changing an existing PIN needs one of these two: the current PIN, or the reset code sent on request.
  currentPin: Pin.optional(),
  resetCode: Pin.optional(),
});

export const VaultStepOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  lockedUntil: timestamp.nullable(),
});

export const VaultResetCodeOutput = z.object({ ok: z.boolean(), message: z.string() });

export const VaultRecoveryOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  // The recovered PIN, shown once on the person's own phone as on the website.
  pin: z.string().nullable(),
  fee: z.number(),
  overdraft: z.boolean(),
});
