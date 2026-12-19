import { z } from "zod/v4";

const Review = z.object({
  reviewedBy: z.string().nullable(),
  reviewedAt: z.iso.datetime({ offset: true }).nullable(),
  sentTo: z.string().nullable(),
  notes: z.string().nullable(),
  // Set when Procurement corrected the amount.
  originalAmount: z.number().nullable(),
  correctedAmount: z.number().nullable(),
});

export const ReviewRequest = z.object({
  // Unique in the list: the kind of record and its number.
  key: z.string(),
  title: z.string(),
  // "Meal Plan", "Requisition" and so on.
  kind: z.string(),
  description: z.string().nullable(),
  amount: z.number().nullable(),
  requestedBy: z.string(),
  department: z.string().nullable(),
  filedAt: z.iso.datetime({ offset: true }),
  // Where the request is now, as saved: "Pending Admin", "pending" and so on.
  stage: z.string(),
  // "Waiting for review", "Sent back by an administrator", "Cleared by Procurement", "Rejected at Procurement" or
  // "Correction requested".
  state: z.string(),
  // True while Procurement still has to decide.
  needsAction: z.boolean(),
  // Set when an administrator (or the automatic meal-plan checks) sent it back.
  sentBack: z
    .object({
      by: z.string().nullable(),
      at: z.iso.datetime({ offset: true }).nullable(),
      reason: z.string().nullable(),
      times: z.number(),
    })
    .nullable(),
  review: Review.nullable(),
});

export const ReviewedRequest = z.object({
  key: z.string(),
  title: z.string(),
  requestedBy: z.string().nullable(),
  amount: z.number().nullable(),
  // "Cleared by Procurement" or "Rejected at Procurement".
  state: z.string(),
  cleared: z.boolean(),
  // Where the request is now, or "removed" when it no longer exists.
  stage: z.string(),
  review: Review,
});

export const ProcurementReviewOutput = z.object({
  // Requests still needing Procurement's decision.
  waiting: z.number(),
  // Every money request in front of Procurement, newest first: those needing a decision and those being followed.
  queue: z.array(ReviewRequest),
  // The 50 newest decisions.
  history: z.array(ReviewedRequest),
});
