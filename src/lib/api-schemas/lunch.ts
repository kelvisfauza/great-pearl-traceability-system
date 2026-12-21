import { z } from "zod/v4";

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Answer = z.object({ ok: z.boolean(), message: z.string() });

const List = z.object({
  id: z.uuid(),
  date: z.string(),
  amount: z.number(),
  people: z.number(),
  total: z.number(),
  state: z.string(),
  // Still waiting for an Admin or Finance.
  waiting: z.boolean(),
  by: z.string(),
});

export const LunchDeskOutput = z.object({
  today: Day,
  standard: z.number(),
  // Only administrators make a new list.
  canCreate: z.boolean(),
  lists: z.array(List),
});

export const LunchListInput = z.object({ id: z.uuid() });
export const LunchListOutput = List.extend({
  note: z.string().nullable(),
  approvedBy: z.string().nullable(),
  releasedBy: z.string().nullable(),
  rejection: z.string().nullable(),
  canRelease: z.boolean(),
  canReject: z.boolean(),
  // Why this person cannot release, when they cannot.
  actionNote: z.string().nullable(),
  // What GosentePay charges the company if the list is sent to phones.
  phoneFees: z.number(),
  persons: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      phone: z.string(),
      amount: z.number(),
      state: z.string(),
      sent: z.boolean(),
      problem: z.string().nullable(),
    }),
  ),
});

export const LunchStaffOutput = z.object({
  staff: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      department: z.string().nullable(),
      phone: z.string(),
    }),
  ),
});

export const CreateLunchListInput = z.object({
  date: Day,
  amount: z.number().int(),
  note: z.string().trim().max(500).optional(),
  people: z
    .array(z.object({ employeeId: z.uuid(), phone: z.string().max(30) }))
    .min(1)
    .max(500),
  // The total the person saw on the check step.
  total: z.number(),
});

export const RejectLunchListInput = z.object({
  id: z.uuid(),
  reason: z.string().trim().min(1).max(500),
});
export const ReleaseLunchListInput = z.object({
  id: z.uuid(),
  mode: z.enum(["phone", "wallet"]),
  total: z.number(),
});
export const LunchAnswer = Answer;

export const PerDiemDeskOutput = z.object({
  requests: z.array(
    z.object({
      id: z.uuid(),
      number: z.string(),
      destination: z.string(),
      amount: z.number(),
      state: z.string(),
      // Printed but its number not yet entered.
      draft: z.boolean(),
      waiting: z.boolean(),
      rejection: z.string().nullable(),
    }),
  ),
});
export const SubmitPerDiemInput = z.object({
  number: z.string().trim().min(1).max(40),
});
