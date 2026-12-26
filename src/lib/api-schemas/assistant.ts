import { z } from "zod/v4";

export const AssistantInput = z.object({
  query: z.string().trim().min(2).max(500),
  // The earlier turns of this conversation, oldest first, so a follow-up question is understood.
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).max(10).optional(),
});

export const AssistantOutput = z.object({
  // False when the assistant could not be reached; `answer` then says so.
  ok: z.boolean(),
  answer: z.string(),
  records: z.array(
    z.object({
      id: z.string(),
      // What it is, in words: "Supplier", "Coffee record" and so on.
      kind: z.string(),
      title: z.string(),
      detail: z.string().nullable(),
      // The website page it lives on ("/suppliers"); the phone opens its own screen for that page when it has one.
      path: z.string().nullable(),
    }),
  ),
  links: z.array(z.object({ label: z.string(), path: z.string() })),
});
