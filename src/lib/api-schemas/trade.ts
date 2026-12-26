import { z } from "zod/v4";

const Price = z.object({ label: z.string(), price: z.number() });

export const TradeDeskOutput = z.object({
  updatedAt: z.iso.datetime({ offset: true }).nullable(),
  // Saved figures only: a missing one is null, never a made-up default.
  iceArabica: z.number().nullable(),
  robustaInternational: z.number().nullable(),
  exchangeRate: z.number().nullable(),
  buying: z.array(
    z.object({ coffee: z.string(), price: z.number().nullable(), outturn: z.number().nullable(), moisture: z.number().nullable(), foreignMatter: z.number().nullable() }),
  ),
  localPrices: z.array(Price),
  history: z.array(
    z.object({ day: z.string(), arabica: z.number().nullable(), robusta: z.number().nullable(), sorted: z.number().nullable(), recordedBy: z.string().nullable() }),
  ),
});

const Basis = z.object({ moisture: z.number().optional(), outturn: z.number().optional(), fm: z.number().optional() });

export const PriceRequestOutput = z.object({
  // The day the prices being set are for, and whether that is tomorrow (from 7 PM in Uganda).
  targetDay: z.string(),
  nextDay: z.boolean(),
  todaySet: z.boolean(),
  tomorrowSet: z.boolean(),
  waiting: z.object({ targetDay: z.string().nullable(), sentAt: z.iso.datetime({ offset: true }) }).nullable(),
  rejected: z.array(z.object({ id: z.string(), reason: z.string().nullable(), reviewedBy: z.string().nullable() })),
  rows: z.array(z.object({ key: z.string(), location: z.string(), quality: z.string(), lastPrice: z.number().nullable() })),
});

export const SubmitPriceRequestInput = z.object({
  prices: z.record(z.string(), z.number()),
  params: z.record(z.string(), Basis),
  iceArabica: z.number(),
  robusta: z.number(),
  exchangeRate: z.number(),
  textSuppliers: z.boolean(),
});
export const SubmitPriceRequestOutput = z.object({ ok: z.boolean(), message: z.string() });

// The buying prices shown before sign-in and on the Dashboard: saved figures only, a missing one is null.
export const BuyingPricesOutput = z.object({
  updatedAt: z.iso.datetime({ offset: true }).nullable(),
  buying: z.array(z.object({ coffee: z.string(), price: z.number().nullable() })),
  localPrices: z.array(Price),
});
