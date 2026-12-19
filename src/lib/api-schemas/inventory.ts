import { z } from "zod/v4";

export const InventoryStockInput = z.object({
  // Matches the batch code, the coffee type or a supplier in the batch.
  search: z.string().max(100).optional(),
});

export const InventoryBatch = z.object({
  id: z.string(),
  batchCode: z.string(),
  coffeeType: z.string(),
  // The batch day, YYYY-MM-DD.
  date: z.string(),
  receivedKg: z.number(),
  remainingKg: z.number(),
  // "In stock", "Selling" or "Sold out".
  status: z.string(),
  soldOut: z.boolean(),
});

export const InventoryStockOutput = z.object({
  // The whole store's figures, whatever the search.
  summary: z.object({
    activeBatches: z.number(),
    soldOutBatches: z.number(),
    availableKg: z.number(),
    robustaKg: z.number(),
    arabicaKg: z.number(),
    remainingPercent: z.number(),
  }),
  // Every batch with coffee left, newest first; with a search, those that match.
  active: z.array(InventoryBatch),
  // The 50 newest sold-out batches; with a search, the newest that match.
  soldOut: z.array(InventoryBatch),
});

export const InventoryBatchInput = z.object({ batchId: z.string().regex(/^[0-9a-fA-F-]{36}$/) });

export const InventoryBatchOutput = z.object({
  batch: InventoryBatch,
  // The deliveries that make up the batch, oldest first.
  deliveries: z.array(z.object({ id: z.string(), supplier: z.string(), kilograms: z.number(), date: z.string() })),
  // What has been taken out of the batch for sales, oldest first.
  sales: z.array(
    z.object({ id: z.string(), customer: z.string().nullable(), kilograms: z.number(), date: z.string() }),
  ),
});
