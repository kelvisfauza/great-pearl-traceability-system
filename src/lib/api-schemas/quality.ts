import { z } from "zod/v4";

export const QualityDeskInput = z.object({
  // Matches the supplier name or the batch number of finished assessments.
  search: z.string().max(100).optional(),
});

export const QualityWaiting = z.object({
  id: z.string(),
  // The delivery day, YYYY-MM-DD.
  date: z.string(),
  supplier: z.string(),
  coffeeType: z.string(),
  kilograms: z.number(),
  bags: z.number(),
  batchNumber: z.string(),
  // Whole days since the delivery day.
  daysWaiting: z.number(),
  // Waiting more than 3 days.
  overdue: z.boolean(),
});

export const QualityAssessment = z.object({
  id: z.string(),
  batchNumber: z.string(),
  supplier: z.string(),
  coffeeType: z.string(),
  kilograms: z.number().nullable(),
  // Readings in percent, as saved.
  moisture: z.number(),
  group1: z.number().nullable(),
  group2: z.number().nullable(),
  outturn: z.number().nullable(),
  // UGX per kilogram; null when no price is saved.
  pricePerKg: z.number().nullable(),
  // Where the assessment stands, already in plain words.
  status: z.string(),
  rejected: z.boolean(),
  assessedBy: z.string(),
  // The assessment day, YYYY-MM-DD.
  assessedOn: z.string(),
  today: z.boolean(),
});

export const QualityDeskOutput = z.object({
  // Every delivery still waiting for an assessment, newest first.
  waiting: z.array(QualityWaiting),
  // The newest finished assessments; with a search, the newest that match.
  assessments: z.array(QualityAssessment),
  // Finished today in Uganda time, whatever the search.
  assessedToday: z.number(),
});

// ---- Entering an assessment ----

// Record ids as saved; older records are not all standard UUIDs.
const RecordId = z.string().regex(/^[0-9a-fA-F-]{36}$/);
const Percent = z.number().min(0).max(100);

export const AssessmentStartInput = z.object({ deliveryId: RecordId });

export const AssessmentStartOutput = z.object({
  delivery: z.object({
    id: z.string(),
    date: z.string(),
    supplier: z.string(),
    coffeeType: z.string(),
    robusta: z.boolean(),
    kilograms: z.number(),
    bags: z.number(),
    batchNumber: z.string(),
  }),
  // False when the caller may look but not save; `reason` then says why.
  canAssess: z.boolean(),
  reason: z.string().nullable(),
  // Where a saved assessment goes for this person: "finance" (final) or "approval" (to the Head of Quality).
  route: z.enum(["finance", "approval"]),
  // Today's saved buying price per kilogram for this coffee type; null when none is saved.
  referencePrice: z.number().nullable(),
  // The supplier's sampling orders not yet linked to a batch, newest first.
  samplingOrders: z.array(
    z.object({
      id: z.string(),
      orderNumber: z.string(),
      sampleType: z.string(),
      sampledBy: z.string(),
      toLabAt: z.iso.datetime({ offset: true }),
      received: z.boolean(),
      moisture: z.number().nullable(),
    }),
  ),
});

const AssessmentReadings = {
  deliveryId: RecordId,
  // UGX per kilogram.
  referencePrice: z.number().positive().max(1_000_000),
  // Readings in percent. A reading left out counts as zero, as on the website.
  moisture: Percent,
  group1: Percent.optional(),
  group2: Percent.optional(),
  below12: Percent.optional(),
  pods: Percent.optional(),
  husks: Percent.optional(),
  stones: Percent.optional(),
  // Arabica only.
  robustaInArabica: Percent.optional(),
  samplingOrderId: RecordId.optional(),
};

export const AssessmentCheckInput = z.object(AssessmentReadings);

export const AssessmentResult = z.object({
  rejected: z.boolean(),
  // Why it is rejected; null when accepted.
  reason: z.string().nullable(),
  // UGX per kilogram; 0 when rejected.
  pricePerKg: z.number(),
  // Price per kilogram times the delivery's kilograms.
  total: z.number(),
  outturn: z.number(),
  foreignMatter: z.number(),
  note: z.string(),
  // Where saving sends it: "rejected", "finance" or "approval".
  route: z.enum(["rejected", "finance", "approval"]),
});

export const AssessmentCheckOutput = z.object({
  ok: z.boolean(),
  // When not ok, what to correct.
  message: z.string(),
  result: AssessmentResult.nullable(),
});

export const NewAssessmentInput = z.object({
  ...AssessmentReadings,
  // The price per kilogram the person saw and confirmed; the save is refused when it no longer matches.
  confirmedPricePerKg: z.number().min(0),
  physicallyAssessedBy: z.string().trim().max(120).optional(),
  formNumber: z.string().trim().max(60).optional(),
  comments: z.string().trim().max(1000).optional(),
});

export const NewAssessmentOutput = z.object({
  ok: z.boolean(),
  // What happened, in plain words; when not ok, why nothing was saved.
  message: z.string(),
  // The assessment's reference, to write on the paper form.
  reference: z.string().nullable(),
});
