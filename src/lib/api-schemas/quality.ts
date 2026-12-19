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
