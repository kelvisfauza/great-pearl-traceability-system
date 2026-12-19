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
