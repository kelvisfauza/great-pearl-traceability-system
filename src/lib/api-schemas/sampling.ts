import { z } from "zod/v4";

export const SamplingOrder = z.object({
  id: z.string(),
  orderNumber: z.string().nullable(),
  supplier: z.string(),
  // The sample type and status, already in plain words.
  sampleType: z.string(),
  status: z.string(),
  // Still to be worked on by the lab.
  waiting: z.boolean(),
  // Created today, Uganda time.
  today: z.boolean(),
  toLabAt: z.iso.datetime({ offset: true }),
  createdAt: z.iso.datetime({ offset: true }),
  sampledBy: z.string(),
  createdBy: z.string().nullable(),
  // The delivery batch this sample is attached to, once it is.
  batchNumber: z.string().nullable(),
});

// Orders of the last seven days, plus every older one the lab has not finished, newest first.
export const SamplingOrdersOutput = z.object({
  orders: z.array(SamplingOrder),
});

export const NewSamplingOrderInput = z.object({
  supplierName: z.string().trim().min(1).max(200),
  sampleType: z.enum(["delivery", "offer_sample", "presample", "dispatch"]),
  sampledBy: z.string().trim().min(1).max(120),
  moisture: z.number().min(0).max(100).optional(),
  notes: z.string().trim().max(1000).optional(),
  // Save even though the supplier has similar recent orders, after the person has looked at them.
  allowSimilar: z.boolean().optional(),
  // When the sample was taken, for an order kept on the phone and sent later; now when left out.
  takenAt: z.iso.datetime({ offset: true }).optional(),
  // One number per filled form: an order sent twice with it is saved once.
  opId: z.uuid().optional(),
});

export const NewSamplingOrderOutput = z.object({
  ok: z.boolean(),
  // What happened, in plain words; when not ok, why the order was not saved.
  message: z.string(),
  // Recent orders with the same or a similar supplier name; filled when the person must check them first.
  similar: z.array(SamplingOrder),
  order: SamplingOrder.nullable(),
});

export const SamplingNoticeInput = z.object({
  orderId: z.string().regex(/^[0-9a-fA-F-]{36}$/),
});

// Whether the lab emails and pickup texts for a new order went out.
export const SamplingNoticeOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
});

// ---- Receiving samples in the lab ----

export const LabSample = z.object({
  id: z.string(),
  orderNumber: z.string().nullable(),
  supplier: z.string(),
  // The sample type, already in plain words.
  sampleType: z.string(),
  // True while the lab has not yet received it; false once received and waiting to be assessed.
  toReceive: z.boolean(),
  toLabAt: z.iso.datetime({ offset: true }),
  sampledBy: z.string(),
  createdBy: z.string().nullable(),
  notes: z.string().nullable(),
  // Moisture in percent: Store's reading before receipt, the lab's after.
  moisture: z.number().nullable(),
  // Filled once received.
  receivedGrams: z.number().nullable(),
  receivedAt: z.iso.datetime({ offset: true }).nullable(),
  receivedBy: z.string().nullable(),
  observation: z.string().nullable(),
});

// Every sample the lab has not finished, newest first.
export const LabSamplesOutput = z.object({
  samples: z.array(LabSample),
});

export const ReceiveSampleInput = z.object({
  orderId: z.string().regex(/^[0-9a-fA-F-]{36}$/),
  grams: z.number().positive().max(100_000),
  moisture: z.number().min(0).max(100),
  observation: z.string().trim().max(1000).optional(),
});

export const ReceiveSampleOutput = z.object({
  ok: z.boolean(),
  // What happened, in plain words; when not ok, why nothing was saved.
  message: z.string(),
});
