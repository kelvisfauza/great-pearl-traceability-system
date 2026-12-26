import { z } from "zod/v4";

const timestamp = z.iso.datetime({ offset: true });

// The caller's own withdrawal requests and the stage each has reached.
export const WithdrawalProgressOutput = z.object({
  withdrawals: z.array(
    z.object({
      id: z.string(),
      reference: z.string().nullable(),
      amount: z.number(),
      // The mobile money number the request pays to, or null.
      phone: z.string().nullable(),
      requestedAt: timestamp,
      // waiting: still moving; checking: payment result not confirmed; paid; stopped: rejected, expired or cancelled.
      state: z.enum(["waiting", "checking", "paid", "stopped"]),
      headline: z.string(),
      detail: z.string().nullable(),
      steps: z.array(
        z.object({
          label: z.string(),
          state: z.enum(["done", "now", "later", "stopped"]),
          note: z.string().nullable(),
          at: timestamp.nullable(),
        }),
      ),
    }),
  ),
});
