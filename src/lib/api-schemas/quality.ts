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
  // Assessments waiting for this person's approval; null when they do not approve assessments.
  approvalsWaiting: z.number().nullable(),
  // Sampling orders from Store the lab has still to receive.
  samplesToReceive: z.number(),
});

// ---- Entering an assessment ----

// Record ids as saved; older records are not all standard UUIDs.
const RecordId = z.string().regex(/^[0-9a-fA-F-]{36}$/);
// A Store delivery's own number. Most are the day's batch number (20261214009), a few are long mixed codes, so
// only the characters are checked, never the length.
export const DeliveryId = z
  .string()
  .trim()
  .regex(/^[0-9A-Za-z_-]{1,64}$/);
const Percent = z.number().min(0).max(100);

export const AssessmentStartInput = z.object({ deliveryId: DeliveryId });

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
  deliveryId: DeliveryId,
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

// ---- The Head of Quality's approvals ----

const Reading = z.number().nullable();

export const AssessmentApproval = z.object({
  id: z.string(),
  batchNumber: z.string(),
  supplier: z.string(),
  coffeeType: z.string(),
  // Null when the assessment is not linked to a delivery.
  kilograms: z.number().nullable(),
  bags: z.number().nullable(),
  assessedBy: z.string(),
  physicallyAssessedBy: z.string().nullable(),
  // The assessment day, YYYY-MM-DD.
  assessedOn: z.string(),
  // Readings in percent, as saved.
  moisture: Reading,
  group1: Reading,
  group2: Reading,
  below12: Reading,
  pods: Reading,
  husks: Reading,
  stones: Reading,
  foreignMatter: Reading,
  outturn: Reading,
  // UGX per kilogram the assessor submitted.
  submittedPricePerKg: z.number(),
  formNumber: z.string().nullable(),
  samplingOrderNumber: z.string().nullable(),
  comments: z.string().nullable(),
  note: z.string().nullable(),
  // The readings were over a rejection limit when it was entered.
  rejectedLot: z.boolean(),
  // A stamped analysis form is attached; it is opened on the website.
  analysisFileAttached: z.boolean(),
});

export const AssessmentApprovalRecord = z.object({
  id: z.string(),
  batchNumber: z.string(),
  // "Approved", "Approved, price changed" or "Rejected".
  action: z.string(),
  rejected: z.boolean(),
  reviewer: z.string(),
  submittedPricePerKg: z.number().nullable(),
  approvedPricePerKg: z.number().nullable(),
  notes: z.string().nullable(),
  at: z.iso.datetime({ offset: true }),
});

export const AssessmentApprovalsOutput = z.object({
  // False for Quality staff who are not a Head of Quality, manager or administrator; the lists are then empty.
  canApprove: z.boolean(),
  // Assessments waiting for approval, newest first.
  waiting: z.array(AssessmentApproval),
  // The 30 newest reviews.
  reviewed: z.array(AssessmentApprovalRecord),
});

export const ApprovalDecisionInput = z.object({
  assessmentId: RecordId,
  decision: z.enum(["approve", "reject"]),
  // UGX per kilogram to approve at; required to approve.
  pricePerKg: z.number().positive().max(1_000_000).optional(),
  // The submitted price the reviewer saw; the review is refused when it has changed since.
  seenPricePerKg: z.number().min(0),
  // Required to reject.
  notes: z.string().trim().max(1000).optional(),
});

export const ApprovalDecisionOutput = z.object({
  ok: z.boolean(),
  // What happened, in plain words; when not ok, why nothing was saved.
  message: z.string(),
});
