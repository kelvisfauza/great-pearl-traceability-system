import { z } from "zod/v4";

export const StoreDeliveriesInput = z.object({
  // Matches the supplier name or the batch number.
  search: z.string().max(100).optional(),
  // Show deliveries recorded before this moment: the `nextBefore` of the previous page.
  before: z.iso.datetime({ offset: true }).optional(),
});

export const StoreDelivery = z.object({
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
});

export const StoreDeliveriesOutput = z.object({
  // Today's deliveries in Uganda time, whatever the search.
  today: z.object({
    deliveries: z.number(),
    kilograms: z.number(),
    bags: z.number(),
  }),
  deliveries: z.array(StoreDelivery),
  // Pass as `before` for the next page; null when there are no more.
  nextBefore: z.iso.datetime({ offset: true }).nullable(),
});

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
// Record ids as saved; older records are not all standard UUIDs.
const RecordId = z.string().regex(/^[0-9a-fA-F-]{36}$/);

export const StoreSuppliersInput = z.object({
  // Part of the supplier's name. Left out, the suppliers who delivered most recently come back.
  search: z.string().max(100).optional(),
});

export const StoreSuppliersOutput = z.object({
  suppliers: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      phone: z.string().nullable(),
    }),
  ),
});

export const DeliveryBatchInput = z.object({ date: Day });

// The batch number set aside for a delivery on that day, shown while the delivery is entered.
export const DeliveryBatchOutput = z.object({
  date: z.string(),
  batchNumber: z.string(),
});

export const DeliverySamplingOrdersInput = z.object({ supplierId: RecordId });

// Sampling orders of that supplier not yet attached to a delivery.
export const DeliverySamplingOrdersOutput = z.object({
  orders: z.array(
    z.object({
      id: z.string(),
      orderNumber: z.string().nullable(),
      deliveryTime: z.iso.datetime({ offset: true }),
      sampleType: z.string(),
    }),
  ),
});

export const NewDeliveryInput = z.object({
  // Made once per filled form, so a repeated send saves the delivery once.
  opId: z.uuid(),
  supplierId: RecordId,
  coffeeType: z.enum(["arabica", "robusta"]),
  date: Day,
  kilograms: z.number().positive().max(1_000_000),
  bags: z.number().int().positive().max(100_000),
  batchNumber: z.string().regex(/^\d{11,14}$/),
  sampleTaken: z.boolean(),
  // Required when a sample was taken.
  samplingOrderId: RecordId.optional(),
});

export const NewDeliveryOutput = z.object({
  ok: z.boolean(),
  // What happened, in plain words; when not ok, why the delivery was not saved.
  message: z.string(),
  // The batch number is taken: ask for a new one before saving again.
  newBatchNeeded: z.boolean(),
  delivery: StoreDelivery.nullable(),
});
