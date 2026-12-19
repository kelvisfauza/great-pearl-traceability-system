import { z } from "zod/v4";

export const EudrDeskInput = z.object({
  // Matches the batch number or coffee type of a document, and the buyer or batch of a sale.
  search: z.string().max(100).optional(),
});

export const EudrDocument = z.object({
  id: z.string(),
  batchNumber: z.string(),
  coffeeType: z.string(),
  // The documentation day, YYYY-MM-DD.
  date: z.string(),
  totalKg: z.number(),
  availableKg: z.number(),
  bulkedKg: z.number(),
  receipts: z.number(),
  // "Documented", "Partly sold" or "Sold out".
  status: z.string(),
});

export const EudrSale = z.object({
  id: z.string(),
  // The sale day, YYYY-MM-DD.
  date: z.string(),
  buyer: z.string(),
  batch: z.string(),
  coffeeType: z.string(),
  kilograms: z.number(),
});

export const EudrDeskOutput = z.object({
  // Every saved document and sale, whatever the search.
  summary: z.object({
    documents: z.number(),
    documentedKg: z.number(),
    availableKg: z.number(),
    // Null for staff who may not see EUDR sales.
    soldKg: z.number().nullable(),
    // Traceable batches that still have coffee left.
    batchesWithCoffee: z.number(),
  }),
  // The 50 newest documents; with a search, the newest that match.
  documents: z.array(EudrDocument),
  // The 50 newest sales, or null for staff who may not see EUDR sales.
  sales: z.array(EudrSale).nullable(),
});

export const EudrDocumentInput = z.object({ documentId: z.string().regex(/^[0-9a-fA-F-]{36}$/) });

export const EudrDocumentOutput = z.object({
  document: EudrDocument,
  notes: z.string().nullable(),
  // The document's traceable batches in order.
  batches: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kilograms: z.number(),
      availableKg: z.number(),
      status: z.string(),
      receipts: z.array(z.string()),
    }),
  ),
  // Sales taken from this document, newest first, or null for staff who may not see EUDR sales.
  sales: z.array(EudrSale).nullable(),
});
