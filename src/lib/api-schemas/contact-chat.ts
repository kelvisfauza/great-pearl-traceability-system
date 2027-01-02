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
// wantPerson: the visitor pressed Talk to a person, so the assistant steps aside and the team is told.
export const SendContactChatInput = ContactChatKey.extend({ message: z.string().max(8000), wantPerson: z.boolean().optional() });

const Message = z.object({
  id: z.string(),
  // you: the visitor's own message; team: a reply from the company.
  from: z.enum(["you", "team"]),
  // The first name of the team member who replied, or null.
  name: z.string().nullable(),
  text: z.string(),
  at: timestamp,
  // notice: a line from the system, such as who joined or that the chat ended; message: something somebody said.
  kind: z.enum(["message", "notice"]),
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
  // assistant: the assistant is answering; waiting: the team has been asked to join; joined: a team member is in the chat.
  stage: z.enum(["assistant", "waiting", "joined"]).nullable(),
  // The ticket number of this conversation.
  ticket: z.string().nullable(),
});

// An administrator ending a conversation from the shared inbox.
export const CloseContactChatInput = z.object({ chatId: z.string().max(80), reason: z.enum(["inactivity", "resolved"]) });
export const CloseContactChatOutput = z.object({
  ok: z.boolean(),
  // What happened, in words for the administrator.
  message: z.string(),
});
