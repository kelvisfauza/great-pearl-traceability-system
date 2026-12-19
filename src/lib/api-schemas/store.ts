import { z } from "zod/v4";

export const StoreDeliveriesInput = z.object({
  // Matches the supplier name or the batch number.
  search: z.string().max(100).optional(),
  // Show deliveries recorded before this moment: the `nextBefore` of the previous page.
  before: z.iso.datetime({ offset: true }).optional(),
});

export const StoreDeliveriesOutput = z.object({
  // Today's deliveries in Uganda time, whatever the search.
  today: z.object({ deliveries: z.number(), kilograms: z.number(), bags: z.number() }),
  deliveries: z.array(
    z.object({
      id: z.string(),
      // The delivery day, YYYY-MM-DD.
      date: z.string(),
      supplier: z.string(),
      coffeeType: z.string(),
      kilograms: z.number(),
      bags: z.number(),
      batchNumber: z.string().nullable(),
      // Where the delivery stands, already in plain words.
      stage: z.string(),
      sampleTaken: z.boolean().nullable(),
      recordedAt: z.iso.datetime({ offset: true }),
    }),
  ),
  // Pass as `before` for the next page; null when there are no more.
  nextBefore: z.iso.datetime({ offset: true }).nullable(),
});
