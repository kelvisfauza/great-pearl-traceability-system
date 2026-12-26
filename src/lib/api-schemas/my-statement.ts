import { z } from "zod/v4";

export const StatementInput = z.object({ period: z.string() });

export const StatementQuoteOutput = z.object({
  from: z.string(),
  to: z.string(),
  transactions: z.number(),
  pages: z.number(),
  // The whole price, at the per-page rate.
  fee: z.number(),
  feePerPage: z.number(),
  available: z.number(),
});

export const BuyStatementInput = z.object({ period: z.string(), fee: z.number() });

export const BuyStatementOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  // A short-lived link to the PDF, only when it was made and paid for.
  url: z.string().nullable(),
  fee: z.number(),
  pages: z.number(),
});
