import { z } from "zod/v4";

const timestamp = z.iso.datetime({ offset: true });

// The quick questions shown before a visitor asks for a person.
export const ContactHelpOutput = z.object({
  questions: z.array(z.object({ id: z.string(), question: z.string(), answer: z.string() })),
});

// Lengths are checked in the handler so the refusal can be said in plain words.
export const StartContactChatInput = z.object({
  name: z.string().max(400),
  email: z.string().max(400),
  message: z.string().max(8000),
  source: z.string().max(20).optional(),
});

export const ContactChatKey = z.object({ chatId: z.string().max(80), token: z.string().max(200) });
export const SendContactChatInput = ContactChatKey.extend({ message: z.string().max(8000) });

const Message = z.object({
  id: z.string(),
  // you: the visitor's own message; team: a reply from the company.
  from: z.enum(["you", "team"]),
  // The first name of the team member who replied, or null.
  name: z.string().nullable(),
  text: z.string(),
  at: timestamp,
});

export const ContactChatOutput = z.object({
  ok: z.boolean(),
  // Words to show the visitor when ok is false, otherwise null.
  message: z.string().nullable(),
  chatId: z.string().nullable(),
  // The private key for this conversation; sent only when it starts.
  token: z.string().nullable(),
  status: z.enum(["open", "closed"]).nullable(),
  messages: z.array(Message),
});
