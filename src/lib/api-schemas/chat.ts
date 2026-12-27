import { z } from "zod/v4";

const Stamp = z.iso.datetime({ offset: true });

const Message = z.object({
  id: z.string(),
  // Who wrote it, so the reader can block them from the message. Null for a call line.
  senderId: z.string().nullable().optional(),
  mine: z.boolean(),
  sender: z.string(),
  text: z.string(),
  // A line written by the system about a call, shown centred rather than as someone's message.
  note: z.boolean(),
  at: Stamp,
  read: z.boolean(),
  // A photo or document sent with the message; the phone asks for a link to it when it is opened.
  // audio: a voice note, played inside the conversation; seconds is its length when the sender's phone reported it.
  attachment: z.object({ name: z.string(), image: z.boolean(), size: z.number().nullable(), audio: z.boolean().optional(), seconds: z.number().nullable().optional() }).nullable().optional(),
  // The message this one answers, quoted above it. Null when it answers none or the original was deleted.
  replyTo: z.object({ id: z.string(), sender: z.string(), text: z.string() }).nullable().optional(),
  // Each emoji given to this message, with how many people chose it and whether the reader did.
  reactions: z.array(z.object({ emoji: z.string(), count: z.number(), mine: z.boolean() })).optional(),
});

// loud: the unread messages in chats the reader has not muted, which are the ones worth an alert.
export const ChatSummaryOutput = z.object({ unread: z.number(), loud: z.number().optional() });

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
      // The other person in a private chat is using the system right now.
      online: z.boolean().optional(),
      // The other person's profile photo in a private conversation.
      photo: z.string().nullable().optional(),
      // The reader muted this chat: its new messages make no sound or alert.
      muted: z.boolean().optional(),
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
  // The reader blocked the other person in this private chat.
  blocked: z.boolean().optional(),
  // Under the name: online or last seen for one person, the members for a group.
  status: z.string().optional(),
  online: z.boolean().optional(),
  // Everyone else in the conversation, for starting a group call.
  members: z.array(z.object({ userId: z.uuid(), name: z.string(), photo: z.string().nullable().optional() })).optional(),
  photo: z.string().nullable().optional(),
  messages: z.array(Message),
  // True when older messages exist than the ones listed.
  older: z.boolean(),
});

export const SendMessageInput = z.object({ id: z.uuid(), text: z.string().max(4000), replyToId: z.uuid().optional() });
export const SendMessageOutput = z.object({ ok: z.boolean(), message: z.string(), sent: Message.nullable() });

export const ChatPeopleInput = z.object({ search: z.string().trim().max(80).optional() });
export const ChatPeopleOutput = z.object({
  people: z.array(z.object({ userId: z.uuid(), name: z.string(), department: z.string(), position: z.string(), photo: z.string().nullable().optional() })),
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
      video: z.boolean().optional(),
      at: Stamp,
    }),
  ),
});

export const IncomingCallOutput = z.object({
  call: z.object({ id: z.uuid(), callerId: z.uuid(), name: z.string(), video: z.boolean() }).nullable(),
  // A group call this person has been invited to and has not answered.
  group: z.object({ id: z.uuid(), hostId: z.uuid(), name: z.string(), title: z.string().nullable(), video: z.boolean() }).nullable().optional(),
});

// ownServers: the phone already holds the connection details (getCallServers), so the call does not wait for them.
export const PlaceCallInput = z.object({ userId: z.uuid(), video: z.boolean().optional(), ownServers: z.boolean().optional() });
export const PlaceCallOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  callId: z.uuid().nullable(),
  me: z.uuid(),
  name: z.string(),
  iceServers: z.array(IceServer),
  // True when nothing was rung because the colleague is signed in nowhere; message says so.
  offline: z.boolean().optional(),
  // How the colleague is being reached: "online" in the system now, "phone" rung while its app is closed.
  reach: z.enum(["online", "phone"]).optional(),
});

export const CallReachInput = z.object({ userId: z.uuid() });
export const CallReachOutput = z.object({ reach: z.enum(["online", "phone", "offline"]).nullable(), message: z.string().nullable() });

export const CallIdInput = z.object({ id: z.uuid() });
export const AnswerCallInput = z.object({ id: z.uuid(), ownServers: z.boolean().optional() });
export const CallServersOutput = z.object({ iceServers: z.array(IceServer) });
export const RingCallOutput = z.object({ ok: z.boolean() });
export const AnswerCallOutput = z.object({ ok: z.boolean(), message: z.string(), me: z.uuid(), iceServers: z.array(IceServer) });
export const CallStateOutput = z.object({ status: z.string(), over: z.boolean() });

export const FinishCallInput = z.object({ id: z.uuid(), outcome: z.enum(["declined", "ended", "missed"]) });
export const FinishCallOutput = z.object({ ok: z.boolean(), message: z.string() });

// ---- Attachments ----

export const StartAttachmentInput = z.object({ id: z.uuid(), name: z.string().trim().min(1).max(200), mime: z.string().max(120), bytes: z.number().int().positive() });
export const StartAttachmentOutput = z.object({ ok: z.boolean(), message: z.string(), uploadUrl: z.string().nullable(), path: z.string().nullable() });
export const FinishAttachmentInput = z.object({
  id: z.uuid(),
  path: z.string().min(3).max(300),
  name: z.string().trim().min(1).max(200),
  mime: z.string().max(120),
  bytes: z.number().int().positive(),
  // A voice note's length, shown beside its play button.
  seconds: z.number().min(0).max(3600).optional(),
  replyToId: z.uuid().optional(),
});
export const AttachmentLinkInput = z.object({ messageId: z.uuid() });
export const AttachmentLinkOutput = z.object({ url: z.string().nullable(), name: z.string(), image: z.boolean() });

// ---- Reactions and deleting ----

// emoji null takes the caller's reaction off the message.
export const ReactInput = z.object({ messageId: z.uuid(), emoji: z.string().max(16).nullable() });
export const ReactOutput = z.object({ ok: z.boolean(), message: z.string(), reactions: z.array(z.object({ emoji: z.string(), count: z.number(), mine: z.boolean() })) });
// me: gone from the caller's own view only. everyone: the sender removes it for the whole conversation.
export const DeleteMessageInput = z.object({ messageId: z.uuid(), scope: z.enum(["me", "everyone"]) });
export const DeleteMessageOutput = z.object({ ok: z.boolean(), message: z.string() });

// ---- Group calls ----

const CallPerson = z.object({ userId: z.uuid(), name: z.string() });
export const StartGroupCallInput = z.object({ userIds: z.array(z.uuid()).min(1).max(20), video: z.boolean(), conversationId: z.uuid().optional() });
export const GroupCallOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  callId: z.uuid().nullable(),
  me: z.uuid(),
  myName: z.string(),
  title: z.string(),
  video: z.boolean(),
  iceServers: z.array(IceServer),
  // Everyone else invited to the call, whether or not they have joined yet.
  people: z.array(CallPerson),
});
export const GroupCallStateOutput = z.object({ over: z.boolean(), people: z.array(z.object({ userId: z.uuid(), name: z.string(), joined: z.boolean() })) });
export const LeaveGroupCallInput = z.object({ id: z.uuid(), outcome: z.enum(["left", "declined"]) });

// ---- Chat details: who it is with, the reader's own choices, its files and a search ----

export const ChatInfoOutput = z.object({
  id: z.uuid(),
  title: z.string(),
  group: z.boolean(),
  otherUserId: z.uuid().nullable(),
  photo: z.string().nullable(),
  // Online, away or last seen for one person; how many members for a group.
  status: z.string(),
  online: z.boolean(),
  position: z.string(),
  department: z.string(),
  members: z.array(z.object({ userId: z.uuid(), name: z.string(), photo: z.string().nullable(), position: z.string(), blocked: z.boolean().optional() })),
  // The reader blocked the other person in this private chat.
  blocked: z.boolean().optional(),
  // The reader's own choice: no alert or sound for new messages in this chat. Calls still ring.
  muted: z.boolean(),
  // How many photos, documents and voice notes the reader can still see in this chat.
  media: z.number(),
});
export const ChatMuteInput = z.object({ id: z.uuid(), muted: z.boolean() });
export const ChatMuteOutput = z.object({ ok: z.boolean(), message: z.string(), muted: z.boolean() });
export const ClearChatOutput = z.object({ ok: z.boolean(), message: z.string() });

export const ChatMediaOutput = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string(), image: z.boolean(), audio: z.boolean(), size: z.number().nullable(), seconds: z.number().nullable(), at: Stamp, mine: z.boolean(), sender: z.string() })),
});

export const ChatSearchInput = z.object({ id: z.uuid(), text: z.string().trim().min(2).max(80) });
export const ChatSearchOutput = z.object({
  matches: z.array(z.object({ id: z.string(), mine: z.boolean(), sender: z.string(), text: z.string(), at: Stamp })),
  // True when more messages match than the ones listed.
  more: z.boolean(),
});

// ---- Blocking and reporting ----

export const SetBlockInput = z.object({ userId: z.uuid(), blocked: z.boolean() });
export const SetBlockOutput = z.object({ ok: z.boolean(), message: z.string(), blocked: z.boolean() });
export const ReportMessageInput = z.object({ messageId: z.uuid(), reason: z.enum(["abusive", "harassment", "inappropriate", "spam", "other"]) });
export const ReportMessageOutput = z.object({ ok: z.boolean(), message: z.string() });
