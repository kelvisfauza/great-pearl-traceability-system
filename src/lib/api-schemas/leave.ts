import { z } from "zod/v4";

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const LeaveDeskOutput = z.object({
  today: Day,
  applyingAs: z.string(),
  types: z.array(z.string()),
  requests: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      start: z.string().nullable(),
      end: z.string().nullable(),
      days: z.number(),
      reason: z.string(),
      state: z.string(),
      waiting: z.boolean(),
      requestedAt: z.iso.datetime({ offset: true }),
    }),
  ),
});

export const ApplyLeaveInput = z.object({
  type: z.string().trim().min(1).max(60),
  start: Day,
  end: Day,
  reason: z.string().trim().max(1000).optional(),
});

export const ApplyLeaveOutput = z.object({ ok: z.boolean(), message: z.string() });
