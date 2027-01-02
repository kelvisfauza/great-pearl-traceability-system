import { z } from "zod/v4";

// What a phone says it still holds: entries made with no connection that the system does not have yet.
const KeptLine = z.object({
  // What kind of entry, in words ("Delivery", "Sale").
  kind: z.string().trim().min(1).max(40),
  title: z.string().trim().max(200),
  // waiting: sent by itself. needsPerson: refused or must be finished by the person.
  state: z.enum(["waiting", "needsPerson"]),
  enteredAt: z.iso.datetime({ offset: true }),
});

export const KeptReportInput = z.object({
  deviceId: z.string().trim().min(1).max(100),
  deviceName: z.string().trim().max(120).optional(),
  // The 30 oldest entries; the counts cover all of them.
  entries: z.array(KeptLine).max(30),
  waiting: z.number().int().min(0).max(10_000),
  needsPerson: z.number().int().min(0).max(10_000),
});

export const KeptReportOutput = z.object({ ok: z.boolean() });

export const KeptReportsOutput = z.object({
  phones: z.array(
    z.object({
      id: z.string(),
      staffName: z.string(),
      deviceName: z.string().nullable(),
      waiting: z.number(),
      needsPerson: z.number(),
      oldestAt: z.iso.datetime({ offset: true }).nullable(),
      // When this phone last reached the system; entries made since then are not known here.
      reportedAt: z.iso.datetime({ offset: true }),
      entries: z.array(KeptLine),
    }),
  ),
});
