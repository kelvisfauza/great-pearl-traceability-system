import { z } from "zod/v4";

export const MillingDeskOutput = z.object({
  // The Kampala month the figures cover, as its first day (YYYY-MM-DD).
  monthStart: z.string(),
  month: z.object({
    jobs: z.number(),
    kilograms: z.number(),
    // What hulling was charged this month.
    charged: z.number(),
    // Paid at hulling plus later payments recorded this month.
    cashReceived: z.number(),
    // Still unpaid on this month's hulling.
    unpaid: z.number(),
    // The month's expenses and what is left after them; null when the person may not see expenses.
    expenses: z.number().nullable(),
    net: z.number().nullable(),
  }),
  customers: z.object({
    total: z.number(),
    active: z.number(),
    // Customers with a balance to pay, and what they owe together.
    owing: z.number(),
    owed: z.number(),
  }),
  // The 50 newest hulling records.
  recent: z.array(
    z.object({
      id: z.string(),
      customer: z.string(),
      // The hulling day, YYYY-MM-DD.
      date: z.string(),
      kilograms: z.number(),
      ratePerKg: z.number(),
      total: z.number(),
      paid: z.number(),
      balance: z.number(),
    }),
  ),
});

export const MillingCustomersInput = z.object({
  // Matches the customer's name or phone number.
  search: z.string().max(100).optional(),
});

export const MillingCustomersOutput = z.object({
  // Up to 50 customers, those owing the most first; with a search, those that match.
  customers: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      phone: z.string().nullable(),
      balance: z.number(),
      active: z.boolean(),
    }),
  ),
});
