import { z } from "zod/v4";

const WeekType = z.object({
  coffeeType: z.string(),
  deliveries: z.number(),
  bags: z.number(),
  kilograms: z.number(),
  // Kilograms that have a saved buying price, and their weighted average; null when none is priced.
  pricedKg: z.number(),
  averagePrice: z.number().nullable(),
  previousAveragePrice: z.number().nullable(),
  // This week's average against last week's, in percent; null without both.
  changePercent: z.number().nullable(),
});

const FollowUp = z.object({
  id: z.string(),
  title: z.string(),
  detail: z.string(),
  urgent: z.boolean(),
  // "Urgent", "Follow up" or "Info".
  label: z.string(),
  // The supplier's phone number on file, when the follow-up is about a supplier who has one.
  phone: z.string().nullable(),
  // The supplier the follow-up is about, and the reminder text suggested for them, when there is one.
  supplierId: z.string().nullable().optional(),
  reminder: z.string().nullable().optional(),
});

export const ProcurementDeskOutput = z.object({
  // Store deliveries in the current Uganda calendar week, Monday to Sunday (YYYY-MM-DD days).
  week: z.object({
    start: z.string(),
    lastDay: z.string(),
    deliveries: z.number(),
    bags: z.number(),
    kilograms: z.number(),
    types: z.array(WeekType),
  }),
  // The saved reference prices per kilogram, when there are any.
  referencePrices: z.array(z.object({ grade: z.string(), pricePerKg: z.number() })),
  referencePricesUpdatedAt: z.string().nullable(),
  suppliers: z.number(),
  // Whether the caller has filed today's daily procurement report.
  reportFiledToday: z.boolean().optional(),
  // Whether the caller is allowed to send reminder texts to suppliers.
  canSendReminders: z.boolean().optional(),
  followUps: z.object({
    urgent: z.number(),
    followUp: z.number(),
    info: z.number(),
    total: z.number(),
    // Each group carries its full count and its first items, most urgent first.
    groups: z.array(z.object({ name: z.string(), count: z.number(), items: z.array(FollowUp) })),
  }),
});

export const ProcurementSuppliersInput = z.object({
  // Matches the supplier's name or code.
  search: z.string().max(100).optional(),
});

export const ProcurementSuppliersOutput = z.object({
  // Every registered supplier, whatever the search.
  total: z.number(),
  // The first 50 by name; with a search, the first 50 that match.
  suppliers: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      code: z.string().nullable(),
      origin: z.string().nullable(),
      phone: z.string().nullable(),
      // The day the supplier was registered, YYYY-MM-DD.
      registered: z.string().nullable(),
    }),
  ),
});

// ---- The daily procurement report ----

const note = z.string().max(4000).optional();

export const DailyReportEntry = z.object({
  suppliersVisited: z.number().int().min(0).max(100_000),
  kilogramsPurchased: z.number().min(0).max(10_000_000),
  averagePrice: z.number().min(0).max(1_000_000),
  observations: z.string().max(4000),
  issues: note,
  actionsTaken: note,
  deliveriesExpected: note,
  marketNotes: note,
  planNextDay: note,
});

const SavedDailyReport = z.object({
  suppliersVisited: z.number(),
  kilogramsPurchased: z.number(),
  averagePrice: z.number(),
  observations: z.string(),
  issues: z.string(),
  actionsTaken: z.string(),
  deliveriesExpected: z.string(),
  marketNotes: z.string(),
  planNextDay: z.string(),
  // Whether the administrators have been emailed this report.
  emailed: z.boolean(),
});

export const DailyReportOutput = z.object({
  // Today in Uganda, YYYY-MM-DD: the day the report is filed for.
  date: z.string(),
  filingAs: z.string(),
  // The caller's own report for today, when they have filed one.
  report: SavedDailyReport.nullable(),
});

export const SaveDailyReportOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  emailed: z.boolean(),
});

// ---- Reminder texts to suppliers ----

export const SupplierReminderInput = z.object({
  supplierId: z.string().regex(/^[0-9a-fA-F-]{36}$/),
  message: z.string().min(1).max(2000),
});

export const SupplierReminderOutput = z.object({ ok: z.boolean(), message: z.string() });
