import { z } from "zod/v4";

export const Notice = z.object({
  id: z.uuid(),
  title: z.string(),
  message: z.string(),
  // What the system calls it (announcement, system, approval_request and so on); new kinds may appear.
  type: z.string(),
  urgent: z.boolean(),
  read: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
});

export const NoticesOutput = z.object({ unread: z.number().int().min(0), notices: z.array(Notice) });
/** One notification, or every unread one of the caller's when no id is given. */
export const MarkNoticesReadInput = z.object({ id: z.uuid().optional() });
export const MarkNoticesReadOutput = z.object({ ok: z.boolean(), unread: z.number().int().min(0) });
/** Removes one notification, or every one of the caller's when no id is given. */
export const ClearNoticesInput = z.object({ id: z.uuid().optional() });
export const ClearNoticesOutput = z.object({ ok: z.boolean(), removed: z.number().int().min(0), unread: z.number().int().min(0) });
