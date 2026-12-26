import { z } from "zod/v4";

export const PaymentTrackerInput = z.object({
  // "open" (a balance is still owed), "paid" (fully paid) or "all"; open when left out.
  show: z.enum(["open", "paid", "all"]).optional(),
  // Matches the payee's name or the payment's title.
  search: z.string().max(100).optional(),
});

const Stage = z.object({
  id: z.string(),
  // "Part payment 1", "Balance paid" or "Paid in full".
  label: z.string(),
  amount: z.number(),
  method: z.string(),
  reference: z.string().nullable(),
  paidBy: z.string().nullable(),
  at: z.iso.datetime({ offset: true }),
  balanceAfter: z.number(),
});

export const TrackedPayment = z.object({
  id: z.string(),
  payee: z.string(),
  title: z.string(),
  // What kind of payment it is, in words: "Meal plan / provider", "Staff withdrawal" and so on.
  kind: z.string(),
  // "Part paid", "Fully paid" or "Balance rejected".
  state: z.string(),
  fullyPaid: z.boolean(),
  // True while Finance still has a balance to pay.
  balanceOwed: z.boolean(),
  total: z.number(),
  paid: z.number(),
  balance: z.number(),
  paidPercent: z.number(),
  approvedBy: z.string().nullable(),
  // Set when the caller may pay the balance from the phone: the handle to send back and the ways to pay
  // ("yo", "gosentepay", "cash", "bank").
  pay: z.object({ ref: z.string(), methods: z.array(z.string()), hasPhone: z.boolean() }).nullable().default(null),
  // Each payment made so far, oldest first.
  stages: z.array(Stage),
});

export const PaymentTrackerOutput = z.object({
  // Everything still owed on part-paid payments, whatever is shown or searched.
  outstanding: z.number(),
  openCount: z.number(),
  paidCount: z.number(),
  // The newest 300 payments of the kind asked for; with a search, those that match.
  payments: z.array(TrackedPayment),
});
