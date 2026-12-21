import { z } from "zod/v4";

const Stamp = z.iso.datetime({ offset: true });

const Message = z.object({
  id: z.string(),
  mine: z.boolean(),
  sender: z.string(),
  text: z.string(),
  // A line written by the system about a call, shown centred rather than as someone's message.
  note: z.boolean(),
  at: Stamp,
  read: z.boolean(),
});

export const ChatSummaryOutput = z.object({ unread: z.number() });

export const ChatDeskOutput = z.object({
  unread: z.number(),
  conversations: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      group: z.boolean(),
      members: z.number(),
      preview: z.string(),
      lastAt: Stamp.nullable(),
      unread: z.number(),
    }),
  ),
});

export const ChatThreadInput = z.object({ id: z.uuid() });
export const ChatThreadOutput = z.object({
  id: z.uuid(),
  title: z.string(),
  group: z.boolean(),
  // The other person in a private chat, so they can be called from the conversation.
  otherUserId: z.uuid().nullable(),
  messages: z.array(Message),
  // True when older messages exist than the ones listed.
  older: z.boolean(),
});

export const SendMessageInput = z.object({ id: z.uuid(), text: z.string().max(4000) });
export const SendMessageOutput = z.object({ ok: z.boolean(), message: z.string(), sent: Message.nullable() });

export const ChatPeopleInput = z.object({ search: z.string().trim().max(80).optional() });
export const ChatPeopleOutput = z.object({
  people: z.array(z.object({ userId: z.uuid(), name: z.string(), department: z.string(), position: z.string() })),
});

export const OpenChatInput = z.object({ userId: z.uuid() });
export const OpenChatOutput = z.object({ id: z.uuid(), title: z.string() });

const IceServer = z.object({ urls: z.array(z.string()), username: z.string().optional(), credential: z.string().optional() });

export const CallDeskOutput = z.object({
  calls: z.array(
    z.object({
      id: z.uuid(),
      userId: z.uuid(),
      name: z.string(),
      outgoing: z.boolean(),
      state: z.string(),
      missed: z.boolean(),
      at: Stamp,
    }),
  ),
});

export const IncomingCallOutput = z.object({
  call: z.object({ id: z.uuid(), callerId: z.uuid(), name: z.string(), video: z.boolean() }).nullable(),
});

export const PlaceCallInput = z.object({ userId: z.uuid() });
export const PlaceCallOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  callId: z.uuid().nullable(),
  me: z.uuid(),
  name: z.string(),
  iceServers: z.array(IceServer),
});

export const CallIdInput = z.object({ id: z.uuid() });
export const AnswerCallOutput = z.object({ ok: z.boolean(), message: z.string(), me: z.uuid(), iceServers: z.array(IceServer) });
export const CallStateOutput = z.object({ status: z.string(), over: z.boolean() });

export const FinishCallInput = z.object({ id: z.uuid(), outcome: z.enum(["declined", "ended", "missed"]) });
export const FinishCallOutput = z.object({ ok: z.boolean(), message: z.string() });
