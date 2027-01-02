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

// What the caller may record from the phone, decided as the saved records' own rules decide it.
export const MillingRightsOutput = z.object({ canRecord: z.boolean(), canRecordPayments: z.boolean() });

const CustomerId = z.string().regex(/^[0-9a-fA-F-]{36}$/);

export const MillingHullingInput = z.object({
  customerId: CustomerId,
  kilograms: z.number().positive().max(100_000),
  ratePerKg: z.number().positive().max(100_000),
  amountPaid: z.number().min(0).max(1_000_000_000),
  // The charge the person was shown; nothing is saved if the server works out a different one.
  seenTotal: z.number().min(0),
  notes: z.string().trim().max(500).optional(),
  // The hulling day (YYYY-MM-DD) when the record was kept on the phone and sent later; today when left out.
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  // One number per filled form: a record sent twice with it is saved once.
  opId: z.uuid().optional(),
});

export const MillingPaymentInput = z.object({
  customerId: CustomerId,
  amount: z.number().positive().max(1_000_000_000),
  method: z.enum(["Cash", "Mobile Money", "Bank Transfer"]),
  notes: z.string().trim().max(500).optional(),
});

export const MillingCustomerInput = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(20).optional(),
  address: z.string().trim().max(200).optional(),
  openingBalance: z.number().min(0).max(1_000_000_000).optional(),
  // One number per filled form: a customer sent twice with it is added once.
  opId: z.uuid().optional(),
});

export const MillingSavedOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  // What the customer owes after the save; null when nothing was saved.
  balance: z.number().nullable(),
});
