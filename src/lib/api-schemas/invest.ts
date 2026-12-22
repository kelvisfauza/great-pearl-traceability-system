import { z } from "zod/v4";

const Uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

const Investment = z.object({
  id: z.string(),
  amount: z.number(),
  // Percent over the whole term, as saved on this investment (older ones keep their rate).
  rate: z.number(),
  startedOn: z.string(),
  maturesOn: z.string(),
  // "active", "matured", "withdrawn_early" or another saved state; the label is ready to show.
  state: z.string(),
  stateLabel: z.string(),
  active: z.boolean(),
  daysLeft: z.number(),
  // How far through the term it is, 0 to 1.
  progress: z.number(),
  // What it pays if left to mature.
  payoutAtMaturity: z.number(),
  // What taking it out today pays; null once it is closed.
  earlyExit: z.object({ days: z.number(), interest: z.number(), penalty: z.number(), payout: z.number() }).nullable(),
  // What a closed investment paid and when; null while it is growing.
  paid: z.object({ amount: z.number(), interest: z.number(), at: z.string().nullable() }).nullable(),
});

export const InvestDeskOutput = z.object({
  // Wallet money that can be invested now.
  available: z.number(),
  minimum: z.number(),
  // Terms for a new investment.
  rate: z.number(),
  months: z.number(),
  // Share of the interest earned so far that an early exit gives up, e.g. 0.05.
  earlyPenalty: z.number(),
  totalInvested: z.number(),
  expectedReturn: z.number(),
  investments: z.array(Investment),
});

export const InvestInput = z.object({ amount: z.number().int().positive().max(100_000_000) });
export const InvestEarlyInput = z.object({ investmentId: Uuid });
export const InvestSavedOutput = z.object({ ok: z.boolean(), message: z.string() });
