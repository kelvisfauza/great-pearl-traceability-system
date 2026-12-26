import { z } from "zod/v4";

export const AnnouncementDeskOutput = z.object({
  // Whether this person may send announcements (administrators and HR, as on the website).
  canCreate: z.boolean(),
  departments: z.array(z.string()),
});

export const CreateAnnouncementInput = z.object({
  title: z.string().trim().min(1).max(150),
  message: z.string().trim().min(1).max(2000),
  // True for every active member of staff; otherwise the departments chosen.
  everyone: z.boolean(),
  departments: z.array(z.string().max(60)).max(20),
  priority: z.enum(["high", "medium", "low"]),
  // Also text it to their phones.
  sendSms: z.boolean(),
});

export const CreateAnnouncementOutput = z.object({ ok: z.boolean(), message: z.string() });
