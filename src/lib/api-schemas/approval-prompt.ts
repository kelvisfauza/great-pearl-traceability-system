import { z } from "zod/v4";

export const SendApprovalToPhoneInput = z.object({
  // The request under each name the phone may list it by; the first one the phone can approve is used.
  refs: z.array(z.string().min(1).max(100)).min(1).max(3),
  title: z.string().trim().max(160).optional(),
});
export const SendApprovalToPhoneOutput = z.object({
  // "sent": an alert went to the phone. "open_app": no phone could be alerted, the person opens the app.
  // "website": the phone cannot decide this kind of request, so the website carries on.
  state: z.enum(["sent", "open_app", "website"]),
  message: z.string(),
});
export const TakeApprovalPromptOutput = z.object({
  prompt: z.object({ ref: z.string(), title: z.string().nullable() }).nullable(),
});
