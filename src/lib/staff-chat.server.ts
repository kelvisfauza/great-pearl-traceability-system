// Messages and voice calls for the phone. Every read and save runs as the signed-in caller against the same
// conversations, messages and call records the website uses, so the two never hold separate histories and the
// existing access rules decide who sees what.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type {
  AnswerCallOutput,
  AttachmentLinkOutput,
  CallDeskOutput,
  CallReachOutput,
  CallServersOutput,
  CallStateOutput,
  ChatDeskOutput,
  ChatInfoOutput,
  ChatMediaOutput,
  ChatMuteOutput,
  ChatSearchOutput,
  ClearChatOutput,
  ChatPeopleOutput,
  ChatThreadOutput,
  DeleteMessageOutput,
  FinishCallOutput,
  GroupCallOutput,
  GroupCallStateOutput,
  IncomingCallOutput,
  OpenChatOutput,
  PlaceCallOutput,
  ReactOutput,
  ReportMessageOutput,
  RingCallOutput,
  SetBlockOutput,
  SendMessageOutput,
  StartAttachmentOutput,
} from "./api-schemas/chat";
import { pushToPeople } from "./push.server";
import { requireActiveStaff } from "./staff-home.server";
import { photoLinks, staffPhotos } from "./staff-photos.server";
import {
  callFinish,
  callerGaveUp,
  callIsOver,
  ringIsStale,
  callLogLabel,
  callLogOutcome,
  callSeconds,
  callStateLabel,
  afterClear,
  callTextOnMiss,
  callTextOnPlace,
  callTextWords,
  type CallTextKind,
  searchPattern,
  attachmentPath,
  attachmentPathOf,
  attachmentProblem,
  conversationTitle,
  deleteProblem,
  GROUP_RING_WINDOW_MS,
  groupCallProblem,
  isAudioType,
  isImageType,
  isReaction,
  lastSeenLabel,
  messageProblem,
  messageText,
  offlineCallWords,
  reactionSummary,
  replyPreview,
  reportProblem,
  REPORT_REASON_LABEL,
  type ReportReason,
  withAway,
  RING_WINDOW_MS,
  asCallReach,
  type CallOutcome,
  type CallReach,
} from "./staffChat";

type Client = SupabaseClient<Database>;
type IceServer = z.infer<typeof PlaceCallOutput>["iceServers"][number];
const THREAD_SIZE = 100;
// The name the website gives the line a finished call leaves in a conversation.
const CALL_NOTE = "Call";
const ATTACHMENTS = "chat-attachments";
// The website saves a one-day link with each attachment; the phone does the same.
const SAVED_LINK_SECONDS = 86_400;
const OPEN_LINK_SECONDS = 3600;
const STUN: IceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];

const stamp = (value: string) => new Date(value).toISOString();

interface Person {
  photo?: string | null;
  userId: string;
  name: string;
  department: string;
  position: string;
}

/** Active staff with a sign-in, from the same secured list the website's chat uses. */
async function directory(supabase: Client): Promise<Person[]> {
  const { data, error } = await supabase.rpc("get_employee_directory");
  if (error) throw error;
  const seen = new Set<string>();
  const people: Person[] = [];
  for (const row of data ?? []) {
    if (!row.auth_user_id || seen.has(row.auth_user_id)) continue;
    seen.add(row.auth_user_id);
    people.push({ userId: row.auth_user_id, name: (row.name ?? "").trim() || "Colleague", department: row.department ?? "", position: row.job_position ?? "", photo: row.avatar_url ?? null });
  }
  return people.sort((a, b) => a.name.localeCompare(b.name));
}

async function names(supabase: Client, userIds: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return found;
  const { data, error } = await supabase.rpc("get_chat_participants_info", { _user_ids: unique });
  // A failed name read never hides the conversations themselves.
  if (error) return found;
  for (const row of data ?? []) if (row.auth_user_id && row.name) found.set(row.auth_user_id, row.name.trim());
  return found;
}

/** Online or last seen for people the caller shares a conversation with; a failed read shows nobody as online. */
async function presence(supabase: Client, userIds: string[], now: Date = new Date()): Promise<Map<string, { online: boolean; label: string }>> {
  const found = new Map<string, { online: boolean; label: string }>();
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return found;
  const { data, error } = await supabase.rpc("get_chat_presence", { _user_ids: unique });
  if (error) return found;
  for (const row of data ?? []) if (row.user_id) found.set(row.user_id, lastSeenLabel(row.status, row.last_seen, now));
  // Not using the system now, but signed in on a phone that a call or message still reaches: away, not offline.
  const quiet = [...found].filter(([, seen]) => !seen.online).map(([id]) => id);
  const ringable = await signedInPhones(quiet);
  for (const id of quiet) found.set(id, withAway(found.get(id)!, ringable.has(id)));
  return found;
}

/** Which of these people are signed in on a phone that can be rung. Read with the server's own key; a failed read names nobody. */
async function signedInPhones(userIds: string[]): Promise<Set<string>> {
  const phones = new Set<string>();
  if (userIds.length === 0) return phones;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("device_tokens").select("user_id").in("user_id", userIds);
    if (!error) for (const row of data ?? []) if (row.user_id) phones.add(row.user_id);
  } catch {
    // The last-seen line is shown instead.
  }
  return phones;
}

/** Shows the caller as using the system, so colleagues see them online and their last-seen time is true. */
async function markSeen(supabase: Client, userId: string) {
  const now = new Date().toISOString();
  const { data } = await supabase.from("user_presence").update({ status: "online", last_seen: now, updated_at: now }).eq("user_id", userId).select("user_id");
  if (!data || data.length === 0) await supabase.from("user_presence").insert({ user_id: userId, status: "online", last_seen: now });
}

async function myConversationIds(supabase: Client, userId: string): Promise<string[]> {
  const { data, error } = await supabase.from("conversation_participants").select("conversation_id").eq("user_id", userId);
  if (error) throw error;
  return [...new Set((data ?? []).map((row) => row.conversation_id).filter((id): id is string => !!id))];
}

type Choices = { muted: boolean; clearedAt: string | null };

/** The caller's own choices for their chats (muted, cleared), by conversation. */
async function chatChoices(supabase: Client, userId: string, only?: string): Promise<Map<string, Choices>> {
  const query = supabase.from("chat_preferences").select("conversation_id, muted, cleared_at").eq("user_id", userId);
  const { data, error } = await (only ? query.eq("conversation_id", only) : query);
  if (error) throw error;
  return new Map((data ?? []).map((row) => [row.conversation_id, { muted: row.muted, clearedAt: row.cleared_at }]));
}

/** The people who have not muted this chat. Read with the server's own key; a failed read mutes nobody. */
async function notMuted(conversationId: string, people: string[]): Promise<string[]> {
  if (people.length === 0) return people;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("chat_preferences").select("user_id").eq("conversation_id", conversationId).eq("muted", true).in("user_id", people);
    if (error) return people;
    const quiet = new Set((data ?? []).map((row) => row.user_id));
    return people.filter((person) => !quiet.has(person));
  } catch {
    return people;
  }
}

/** Who the caller has blocked (mine) and who has blocked the caller (me). A read that fails blocks nobody, so chats keep opening. */
async function blocksOf(supabase: Client, userId: string): Promise<{ mine: Set<string>; me: Set<string> }> {
  const mine = new Set<string>();
  const me = new Set<string>();
  try {
    const { data, error } = await supabase.from("chat_blocks").select("blocker_id, blocked_id").or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);
    if (error) throw error;
    for (const row of data ?? []) {
      if (row.blocker_id === userId) mine.add(row.blocked_id);
      else me.add(row.blocker_id);
    }
  } catch (error) {
    console.error("Chat blocks could not be read:", error instanceof Error ? error.message : error);
  }
  return { mine, me };
}

/** How many messages from other people the caller has not read. */
export async function chatSummary(supabase: Client, userId: string): Promise<{ unread: number; loud?: number }> {
  // The open app asks for this every minute, which is what keeps the person shown as online.
  await markSeen(supabase, userId).catch(() => undefined);
  const ids = await myConversationIds(supabase, userId);
  if (ids.length === 0) return { unread: 0, loud: 0 };
  const [{ data, error }, choices, blocks] = await Promise.all([
    supabase.from("messages").select("conversation_id, sender_id").in("conversation_id", ids).neq("sender_id", userId).is("read_at", null).limit(5000),
    // A failed read of the person's choices mutes nothing.
    chatChoices(supabase, userId).catch(() => new Map<string, Choices>()),
    blocksOf(supabase, userId),
  ]);
  if (error) throw error;
  // Messages from someone the reader blocked are never counted as waiting.
  const rows = (data ?? []).filter((row) => !blocks.mine.has(row.sender_id ?? ""));
  return { unread: rows.length, loud: rows.filter((row) => !choices.get(row.conversation_id ?? "")?.muted).length };
}

export async function chatDesk(supabase: Client, userId: string): Promise<z.infer<typeof ChatDeskOutput>> {
  await requireActiveStaff(supabase, userId);
  const ids = await myConversationIds(supabase, userId);
  if (ids.length === 0) return { unread: 0, conversations: [] };

  const [conversations, members, recent, unreadRows, hidden, choices, blocks] = await Promise.all([
    supabase.from("conversations").select("id, name, type, updated_at").in("id", ids),
    supabase.from("conversation_participants").select("conversation_id, user_id").in("conversation_id", ids),
    supabase.from("messages").select("id, conversation_id, sender_id, sender_name, content, type, created_at, metadata").in("conversation_id", ids).order("created_at", { ascending: false }).limit(1000),
    supabase.from("messages").select("conversation_id, sender_id").in("conversation_id", ids).neq("sender_id", userId).is("read_at", null).limit(5000),
    hiddenIds(supabase, userId),
    chatChoices(supabase, userId),
    blocksOf(supabase, userId),
  ]);
  for (const result of [conversations, members, recent, unreadRows]) if (result.error) throw result.error;

  const memberRows = members.data ?? [];
  const nameOf = await names(supabase, memberRows.map((row) => row.user_id).filter((id): id is string => !!id));

  const newest = new Map<string, NonNullable<typeof recent.data>[number]>();
  // A message the reader deleted for themselves is never the line under a chat's name.
  for (const row of recent.data ?? []) if (row.conversation_id && !hidden.has(row.id) && !blocks.mine.has(row.sender_id ?? "") && !newest.has(row.conversation_id) && afterClear(row.created_at, choices.get(row.conversation_id)?.clearedAt)) newest.set(row.conversation_id, row);
  // A quiet conversation whose last message is older than the newest thousand is looked up on its own.
  if ((recent.data ?? []).length === 1000) {
    const quiet = ids.filter((id) => !newest.has(id));
    const found = await Promise.all(
      quiet.map((id) => supabase.from("messages").select("id, conversation_id, sender_id, sender_name, content, type, created_at, metadata").eq("conversation_id", id).order("created_at", { ascending: false }).limit(1)),
    );
    for (const result of found) if (result.data?.[0]?.conversation_id && !blocks.mine.has(result.data[0].sender_id ?? "") && afterClear(result.data[0].created_at, choices.get(result.data[0].conversation_id)?.clearedAt)) newest.set(result.data[0].conversation_id, result.data[0]);
  }

  const otherIds = memberRows.map((row) => row.user_id).filter((id): id is string => !!id && id !== userId);
  const [seen, photoOf] = await Promise.all([presence(supabase, otherIds), staffPhotos(supabase, otherIds)]);

  const unread = new Map<string, number>();
  for (const row of unreadRows.data ?? []) if (row.conversation_id && !blocks.mine.has(row.sender_id ?? "")) unread.set(row.conversation_id, (unread.get(row.conversation_id) ?? 0) + 1);

  // The messages have now reached this phone: the website shows that to the sender as two ticks.
  await supabase.from("messages").update({ delivered_at: new Date().toISOString() }).in("conversation_id", ids).neq("sender_id", userId).is("delivered_at", null);

  const list = (conversations.data ?? []).map((row) => {
    const people = memberRows.filter((member) => member.conversation_id === row.id);
    const others = people.filter((member) => member.user_id !== userId).map((member) => nameOf.get(member.user_id ?? "") ?? "Colleague");
    const last = newest.get(row.id);
    const group = row.type === "group";
    const words = last ? messageText(last.type, last.content, fileName(last.metadata), mimeOf(last.metadata)) : "";
    const from = last && group && last.sender_id !== userId && last.sender_name !== CALL_NOTE ? `${last.sender_name ?? nameOf.get(last.sender_id ?? "") ?? "Colleague"}: ` : last?.sender_id === userId && last.sender_name !== CALL_NOTE ? "You: " : "";
    return {
      id: row.id,
      title: conversationTitle(row.type, row.name, others),
      group,
      members: people.length,
      preview: last ? `${from}${words}`.slice(0, 160) : "No messages yet",
      lastAt: last ? stamp(last.created_at) : null,
      unread: unread.get(row.id) ?? 0,
      muted: choices.get(row.id)?.muted ?? false,
      online: !group && people.some((member) => member.user_id !== userId && seen.get(member.user_id ?? "")?.online),
      photo: group ? null : (photoOf.get(people.find((member) => member.user_id !== userId)?.user_id ?? "") ?? null),
      sort: last ? Date.parse(last.created_at) : Date.parse(row.updated_at),
    };
  });
  list.sort((a, b) => b.sort - a.sort);
  return { unread: [...unread.values()].reduce((sum, value) => sum + value, 0), conversations: list.map(({ sort: _sort, ...rest }) => rest) };
}

type MessageRow = { id: string; sender_id: string | null; sender_name: string | null; content: string; type: string; created_at: string; read_at: string | null; metadata?: unknown; reply_to_id?: string | null };
const MESSAGE_COLUMNS = "id, sender_id, sender_name, content, type, created_at, read_at, metadata, reply_to_id";
type Quoted = { id: string; sender: string; text: string };
type Reaction = { emoji: string; count: number; mine: boolean };

const detail = (metadata: unknown) => (metadata && typeof metadata === "object" ? (metadata as Record<string, unknown>) : {});
const fileName = (metadata: unknown) => (typeof detail(metadata)["fileName"] === "string" ? (detail(metadata)["fileName"] as string) : null);
const mimeOf = (metadata: unknown) => (typeof detail(metadata)["mimeType"] === "string" ? (detail(metadata)["mimeType"] as string) : "");

/** The messages this person deleted from their own view. */
async function hiddenIds(supabase: Client, userId: string, among?: string[]): Promise<Set<string>> {
  if (among && among.length === 0) return new Set();
  const query = supabase.from("message_hidden").select("message_id").eq("user_id", userId);
  const { data, error } = await (among ? query.in("message_id", among) : query.limit(5000));
  if (error) throw error;
  return new Set((data ?? []).map((row) => row.message_id));
}

/** Each message's reactions, as the reader sees them. */
async function reactionsOf(supabase: Client, userId: string, messageIds: string[]): Promise<Map<string, Reaction[]>> {
  const found = new Map<string, Reaction[]>();
  if (messageIds.length === 0) return found;
  const { data, error } = await supabase.from("message_reactions").select("message_id, user_id, emoji").in("message_id", messageIds);
  if (error) throw error;
  const byMessage = new Map<string, { user_id: string; emoji: string }[]>();
  for (const row of data ?? []) byMessage.set(row.message_id, [...(byMessage.get(row.message_id) ?? []), row]);
  for (const [id, rows] of byMessage) found.set(id, reactionSummary(rows, userId));
  return found;
}

/** The messages being answered, by id: taken from the ones already read, and looked up when they are older. */
async function quotedOf(supabase: Client, rows: MessageRow[], userId: string, nameOf: Map<string, string>, hidden: Set<string>): Promise<Map<string, Quoted>> {
  const wanted = [...new Set(rows.map((row) => row.reply_to_id).filter((id): id is string => !!id && !hidden.has(id)))];
  const known = new Map(rows.map((row) => [row.id, row]));
  const missing = wanted.filter((id) => !known.has(id));
  if (missing.length > 0) {
    const { data } = await supabase.from("messages").select(MESSAGE_COLUMNS).in("id", missing);
    for (const row of data ?? []) known.set(row.id, row);
  }
  const quoted = new Map<string, Quoted>();
  for (const id of wanted) {
    const row = known.get(id);
    if (!row) continue;
    const sender = row.sender_id === userId ? "You" : (nameOf.get(row.sender_id ?? "") ?? row.sender_name ?? "Colleague");
    quoted.set(id, { id, sender, text: replyPreview(row.type, row.content, fileName(row.metadata), mimeOf(row.metadata)) });
  }
  return quoted;
}

function toMessage(row: MessageRow, userId: string, nameOf: Map<string, string>, extra: { quoted?: Map<string, Quoted>; reactions?: Map<string, Reaction[]> } = {}) {
  const note = row.sender_name === CALL_NOTE;
  const attached = row.type === "image" || row.type === "file";
  const size = detail(row.metadata)["fileSize"];
  const seconds = detail(row.metadata)["duration"];
  const audio = row.type === "file" && isAudioType(mimeOf(row.metadata));
  return {
    attachment: attached
      ? {
          name: audio ? "Voice message" : (fileName(row.metadata) ?? (row.type === "image" ? "Photo" : "Document")),
          image: row.type === "image",
          size: typeof size === "number" ? size : null,
          audio,
          seconds: audio && typeof seconds === "number" ? seconds : null,
        }
      : null,
    replyTo: (row.reply_to_id ? extra.quoted?.get(row.reply_to_id) : null) ?? null,
    reactions: extra.reactions?.get(row.id) ?? [],
    id: row.id,
    senderId: note ? null : row.sender_id,
    mine: row.sender_id === userId,
    sender: note ? "" : (nameOf.get(row.sender_id ?? "") ?? row.sender_name ?? "Colleague"),
    text: attached ? "" : messageText(row.type, row.content),
    note,
    at: stamp(row.created_at),
    read: !!row.read_at,
  };
}

async function conversationFor(supabase: Client, userId: string, id: string) {
  const [conversation, members] = await Promise.all([
    supabase.from("conversations").select("id, name, type").eq("id", id).maybeSingle(),
    supabase.from("conversation_participants").select("user_id").eq("conversation_id", id),
  ]);
  if (conversation.error) throw conversation.error;
  if (members.error) throw members.error;
  const people = (members.data ?? []).map((row) => row.user_id).filter((value): value is string => !!value);
  if (!conversation.data || !people.includes(userId)) throw apiError(404, "This conversation was not found.");
  return { conversation: conversation.data, people };
}

export async function chatThread(supabase: Client, userId: string, id: string): Promise<z.infer<typeof ChatThreadOutput>> {
  // The checks and the messages are asked for together: a chat is opened and refreshed often, so every wait counts.
  // Nothing is returned unless the account and membership checks pass; the messages read is itself limited to members.
  const [, { conversation, people }, choices, { data, error }, blocks] = await Promise.all([
    requireActiveStaff(supabase, userId),
    conversationFor(supabase, userId, id),
    chatChoices(supabase, userId, id),
    supabase.from("messages").select(MESSAGE_COLUMNS).eq("conversation_id", id).order("created_at", { ascending: false }).limit(THREAD_SIZE + 1),
    blocksOf(supabase, userId),
  ]);
  if (error) throw error;
  // A chat the reader cleared starts again from that moment.
  const clearedAt = choices.get(id)?.clearedAt ?? null;
  const kept = (data ?? []).filter((row) => afterClear(row.created_at, clearedAt));
  const read = kept.slice(0, THREAD_SIZE).reverse();
  const ids = read.map((row) => row.id);
  const [hidden, reactions] = await Promise.all([hiddenIds(supabase, userId, ids), reactionsOf(supabase, userId, ids)]);
  // What a blocked person wrote is not shown to the one who blocked them.
  const rows = read.filter((row) => !hidden.has(row.id) && !blocks.mine.has(row.sender_id ?? ""));
  const others = people.filter((person) => person !== userId);
  const group = conversation.type === "group";

  // Opening the conversation reads it, as on the website.
  const now = new Date().toISOString();
  const unread = rows.some((row) => row.sender_id !== userId && !row.read_at);
  const [nameOf, seenBy, photoOf] = await Promise.all([
    names(supabase, people),
    group ? null : presence(supabase, others),
    staffPhotos(supabase, others),
    unread ? supabase.from("messages").update({ read_at: now }).eq("conversation_id", id).neq("sender_id", userId).is("read_at", null) : null,
    supabase.from("conversation_participants").update({ last_read_at: now }).eq("conversation_id", id).eq("user_id", userId),
  ]);
  const otherNames = others.map((person) => nameOf.get(person) ?? "Colleague");
  const seen = seenBy?.get(others[0] ?? "") ?? null;
  const quoted = await quotedOf(supabase, rows, userId, nameOf, hidden);
  return {
    id,
    title: conversationTitle(conversation.type, conversation.name, otherNames),
    status: group ? `${people.length} members: ${["You", ...otherNames].join(", ")}`.slice(0, 120) : (seen?.label ?? "last seen a while ago"),
    online: seen?.online ?? false,
    members: others.map((person) => ({ userId: person, name: nameOf.get(person) ?? "Colleague", photo: photoOf.get(person) ?? null })),
    photo: group ? null : (photoOf.get(others[0] ?? "") ?? null),
    group,
    otherUserId: !group && others.length === 1 ? (others[0] ?? null) : null,
    blocked: !group && others.length === 1 && blocks.mine.has(others[0] ?? ""),
    messages: rows.map((row) => toMessage(row, userId, nameOf, { quoted, reactions })),
    older: kept.length > THREAD_SIZE,
  };
}

/** The website texts a person about the first message waiting for them; later ones stay quiet. */
async function textFirstUnread(supabase: Client, conversationId: string, sent: { id: string; created_at: string }, senderName: string, others: string[]) {
  for (const person of others) {
    const { data: earlier } = await supabase.from("messages").select("id").eq("conversation_id", conversationId).neq("sender_id", person).is("read_at", null).lt("created_at", sent.created_at).limit(1);
    if (earlier && earlier.length > 0) continue;
    const { data: recipient } = await supabase.from("employees").select("name, phone").eq("auth_user_id", person).maybeSingle();
    if (!recipient?.phone) continue;
    const text = await supabase.functions.invoke("send-sms", {
      body: { phone: recipient.phone, message: `Dear ${recipient.name}, you have a new chat from ${senderName || "a colleague"}. Open app to read.`, userName: recipient.name, messageType: "new_chat_message" },
    });
    if (!text.error) await supabase.from("messages").update({ sms_notification_sent: true, sms_notification_sent_at: new Date().toISOString() }).eq("id", sent.id);
  }
}

/**
 * What follows a saved message: the first-unread text, the chat's place in the list and the alert to closed phones.
 * They run together, not one after another, so the sender waits for the slowest of them only; none can fail the send.
 */
async function afterMessage(supabase: Client, conversationId: string, saved: { id: string; created_at: string }, senderName: string, others: string[], words: string, senderId: string) {
  // Someone who blocked the sender, or muted this chat, gets no text and no alert.
  const blocks = await blocksOf(supabase, senderId);
  const loud = await notMuted(conversationId, others.filter((person) => !blocks.me.has(person)));
  await Promise.allSettled([
    textFirstUnread(supabase, conversationId, saved, senderName, loud),
    supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId),
    pushToPeople(loud, { kind: "message", conversationId, from: senderName, text: words }),
  ]);
}

/** Why the caller cannot write in this chat: in a private chat, they blocked the other person. Null when they can. */
async function blockedSend(supabase: Client, userId: string, type: string | null, people: string[]): Promise<string | null> {
  const others = people.filter((person) => person !== userId);
  if (type === "group" || others.length !== 1) return null;
  const blocks = await blocksOf(supabase, userId);
  return blocks.mine.has(others[0] ?? "") ? "You blocked this person. Unblock them in the chat's details to write to them." : null;
}

/** The message being answered, only when it is in this same conversation; anything else is sent as a plain message. */
async function answered(supabase: Client, conversationId: string, replyToId: string | undefined): Promise<MessageRow | null> {
  if (!replyToId) return null;
  const { data } = await supabase.from("messages").select(MESSAGE_COLUMNS).eq("id", replyToId).eq("conversation_id", conversationId).maybeSingle();
  return data ?? null;
}

async function sentMessage(supabase: Client, saved: MessageRow, original: MessageRow | null, userId: string, myName: string) {
  const nameOf = new Map([[userId, myName]]);
  const quoted = original ? await quotedOf(supabase, [saved, original], userId, nameOf, new Set()) : undefined;
  return toMessage(saved, userId, nameOf, quoted ? { quoted } : {});
}

export async function sendChatMessage(supabase: Client, userId: string, entry: { id: string; text: string; replyToId?: string | undefined }): Promise<z.infer<typeof SendMessageOutput>> {
  const problem = messageProblem(entry.text);
  const [me, { conversation, people }] = await Promise.all([requireActiveStaff(supabase, userId), conversationFor(supabase, userId, entry.id)]);
  if (problem) return { ok: false, message: problem, sent: null };
  const refused = await blockedSend(supabase, userId, conversation.type, people);
  if (refused) return { ok: false, message: refused, sent: null };
  const original = await answered(supabase, entry.id, entry.replyToId);

  const { data: saved, error } = await supabase
    .from("messages")
    .insert({ conversation_id: entry.id, sender_id: userId, sender_name: me.name, content: entry.text.trim(), type: "text", ...(original ? { reply_to_id: original.id } : {}) })
    .select(MESSAGE_COLUMNS)
    .single();
  if (error) throw error;

  // The message is saved; a text or an ordering update that fails never turns it into a failure.
  await afterMessage(supabase, entry.id, saved, me.name, people.filter((person) => person !== userId), entry.text, userId);
  return { ok: true, message: "Sent.", sent: await sentMessage(supabase, saved, original, userId, me.name) };
}

export async function chatPeople(supabase: Client, userId: string, search?: string): Promise<z.infer<typeof ChatPeopleOutput>> {
  await requireActiveStaff(supabase, userId);
  const wanted = (search ?? "").trim().toLowerCase();
  const people = (await directory(supabase)).filter((person) => person.userId !== userId);
  const shown = wanted ? people.filter((person) => `${person.name} ${person.department} ${person.position}`.toLowerCase().includes(wanted)) : people;
  const links = await photoLinks(
    supabase,
    shown.map((person) => person.photo),
  );
  return { people: shown.map((person) => ({ userId: person.userId, name: person.name, department: person.department, position: person.position, photo: person.photo ? (links.get(person.photo) ?? null) : null })) };
}

/** The private conversation between two people, created when they have none. A group they share is never used. */
async function directConversation(supabase: Client, userId: string, other: string): Promise<string> {
  const { data: rows, error } = await supabase.from("conversation_participants").select("conversation_id, user_id").in("user_id", [userId, other]);
  if (error) throw error;
  const seenBy = new Map<string, Set<string>>();
  for (const row of rows ?? []) {
    if (!row.conversation_id || !row.user_id) continue;
    seenBy.set(row.conversation_id, (seenBy.get(row.conversation_id) ?? new Set()).add(row.user_id));
  }
  const shared = [...seenBy].filter(([, users]) => users.size === 2).map(([id]) => id);
  if (shared.length > 0) {
    const { data: direct } = await supabase.from("conversations").select("id").in("id", shared).eq("type", "direct");
    for (const candidate of direct ?? []) {
      const { count } = await supabase.from("conversation_participants").select("user_id", { count: "exact", head: true }).eq("conversation_id", candidate.id);
      if ((count ?? 0) === 2) return candidate.id;
    }
  }
  const { data: created, error: createError } = await supabase.from("conversations").insert({ type: "direct", created_by: userId }).select("id").single();
  if (createError) throw createError;
  const { error: memberError } = await supabase.from("conversation_participants").insert([
    { conversation_id: created.id, user_id: userId },
    { conversation_id: created.id, user_id: other },
  ]);
  if (memberError) throw memberError;
  return created.id;
}

async function colleague(supabase: Client, userId: string, other: string): Promise<Person> {
  if (other === userId) throw apiError(400, "Choose a colleague, not yourself.");
  const person = (await directory(supabase)).find((entry) => entry.userId === other);
  if (!person) throw apiError(404, "This colleague is not on the active staff list.");
  return person;
}

export async function openChat(supabase: Client, userId: string, other: string): Promise<z.infer<typeof OpenChatOutput>> {
  await requireActiveStaff(supabase, userId);
  const person = await colleague(supabase, userId, other);
  return { id: await directConversation(supabase, userId, other), title: person.name };
}

// ---- Photos and documents ----

/** Checks the file and hands the phone a one-time address to upload it to, inside the sender's own folder. */
export async function startChatAttachment(
  supabase: Client,
  userId: string,
  entry: { id: string; name: string; mime: string; bytes: number },
  now: Date = new Date(),
): Promise<z.infer<typeof StartAttachmentOutput>> {
  await requireActiveStaff(supabase, userId);
  const problem = attachmentProblem(entry);
  if (problem) return { ok: false, message: problem, uploadUrl: null, path: null };
  await conversationFor(supabase, userId, entry.id);
  const path = attachmentPath(userId, entry.name, now.getTime());
  const { data, error } = await supabase.storage.from(ATTACHMENTS).createSignedUploadUrl(path);
  if (error || !data?.signedUrl) return { ok: false, message: "The file could not be prepared for sending. Try again.", uploadUrl: null, path: null };
  return { ok: true, message: "Ready.", uploadUrl: data.signedUrl, path };
}

/** Saves the message for a file the phone has uploaded, in the same form the website saves it. */
export async function finishChatAttachment(
  supabase: Client,
  userId: string,
  entry: { id: string; path: string; name: string; mime: string; bytes: number; seconds?: number | undefined; replyToId?: string | undefined },
): Promise<z.infer<typeof SendMessageOutput>> {
  const me = await requireActiveStaff(supabase, userId);
  const problem = attachmentProblem(entry);
  if (problem) return { ok: false, message: problem, sent: null };
  // Only a file in the sender's own folder, and one that really arrived, becomes a message.
  if (!entry.path.startsWith(`${userId}/`) || entry.path.includes("..")) return { ok: false, message: "This file was not found. Attach it again.", sent: null };
  const { conversation, people } = await conversationFor(supabase, userId, entry.id);
  const refused = await blockedSend(supabase, userId, conversation.type, people);
  if (refused) return { ok: false, message: refused, sent: null };
  const link = await supabase.storage.from(ATTACHMENTS).createSignedUrl(entry.path, SAVED_LINK_SECONDS);
  if (link.error || !link.data?.signedUrl) return { ok: false, message: "The file did not finish uploading. Attach it again.", sent: null };
  const original = await answered(supabase, entry.id, entry.replyToId);
  const voice = isAudioType(entry.mime);

  const { data: saved, error } = await supabase
    .from("messages")
    .insert({
      conversation_id: entry.id,
      sender_id: userId,
      sender_name: me.name,
      content: link.data.signedUrl,
      type: isImageType(entry.mime) ? "image" : "file",
      metadata: { fileName: entry.name, fileSize: entry.bytes, mimeType: entry.mime, ...(voice && entry.seconds != null ? { duration: Math.round(entry.seconds) } : {}) },
      ...(original ? { reply_to_id: original.id } : {}),
    })
    .select(MESSAGE_COLUMNS)
    .single();
  if (error) throw error;
  await afterMessage(supabase, entry.id, saved, me.name, people.filter((person) => person !== userId), isImageType(entry.mime) ? "Sent a photo" : voice ? "Sent a voice message" : `Sent a document: ${entry.name}`, userId);
  return { ok: true, message: "Sent.", sent: await sentMessage(supabase, saved, original, userId, me.name) };
}

/**
 * A fresh link to open a photo or document. The message is read as the caller, so only someone in the
 * conversation gets this far; the link itself is made with the system's own access because the saved files
 * are private to their sender, and it lasts an hour.
 */
export async function chatAttachmentLink(supabase: Client, userId: string, messageId: string): Promise<z.infer<typeof AttachmentLinkOutput>> {
  await requireActiveStaff(supabase, userId);
  const { data: message, error } = await supabase.from("messages").select("id, conversation_id, content, type, metadata").eq("id", messageId).maybeSingle();
  if (error) throw error;
  if (!message?.conversation_id || (message.type !== "image" && message.type !== "file")) throw apiError(404, "This attachment was not found.");
  await conversationFor(supabase, userId, message.conversation_id);
  const image = message.type === "image";
  const name = fileName(message.metadata) ?? (image ? "Photo" : "Document");
  const path = attachmentPathOf(message.content);
  if (!path) return { url: null, name, image };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.storage.from(ATTACHMENTS).createSignedUrl(path, OPEN_LINK_SECONDS);
  return { url: data?.signedUrl ?? null, name, image };
}

// ---- Reactions and deleting ----

/** A message the caller may act on: it exists and the caller is in its conversation. */
async function messageFor(supabase: Client, userId: string, messageId: string) {
  const { data: message, error } = await supabase.from("messages").select("id, conversation_id, sender_id, sender_name, content, type").eq("id", messageId).maybeSingle();
  if (error) throw error;
  if (!message?.conversation_id) throw apiError(404, "This message was not found. It may have been deleted.");
  await conversationFor(supabase, userId, message.conversation_id);
  return message;
}

/** Gives a message the caller's reaction, changes it, or takes it off (emoji null). One reaction per person per message. */
export async function reactToMessage(supabase: Client, userId: string, entry: { messageId: string; emoji: string | null }): Promise<z.infer<typeof ReactOutput>> {
  await requireActiveStaff(supabase, userId);
  const message = await messageFor(supabase, userId, entry.messageId);
  const current = async () => (await reactionsOf(supabase, userId, [message.id])).get(message.id) ?? [];
  if (message.sender_name === CALL_NOTE) return { ok: false, message: "A call line cannot be given a reaction.", reactions: [] };
  if (entry.emoji !== null && !isReaction(entry.emoji)) return { ok: false, message: "Choose one of the reactions shown.", reactions: await current() };

  const change =
    entry.emoji === null
      ? await supabase.from("message_reactions").delete().eq("message_id", message.id).eq("user_id", userId)
      : await supabase.from("message_reactions").upsert({ message_id: message.id, user_id: userId, emoji: entry.emoji }, { onConflict: "message_id,user_id" });
  if (change.error) throw change.error;
  return { ok: true, message: "Saved.", reactions: await current() };
}

/**
 * Deletes a message. "me" hides it from the caller's own view and leaves it for everyone else; "everyone" removes
 * the saved message, which only its sender may do, and with it the photo, document or voice note it carried.
 */
export async function deleteChatMessage(supabase: Client, userId: string, entry: { messageId: string; scope: "me" | "everyone" }): Promise<z.infer<typeof DeleteMessageOutput>> {
  await requireActiveStaff(supabase, userId);
  const message = await messageFor(supabase, userId, entry.messageId);
  const problem = deleteProblem({ sender_id: message.sender_id, systemLine: message.sender_name === CALL_NOTE }, userId, entry.scope);
  if (problem) return { ok: false, message: problem };

  if (entry.scope === "me") {
    const { error } = await supabase.from("message_hidden").upsert({ message_id: message.id, user_id: userId }, { onConflict: "message_id,user_id", ignoreDuplicates: true });
    if (error) throw error;
    return { ok: true, message: "Deleted for you." };
  }

  const { data: gone, error } = await supabase.from("messages").delete().eq("id", message.id).eq("sender_id", userId).select("id");
  if (error) throw error;
  if (!gone || gone.length === 0) return { ok: false, message: "This message could not be deleted. Try again." };
  // The stored file goes with its message; a file that stays behind never brings the message back.
  const path = message.type === "image" || message.type === "file" ? attachmentPathOf(message.content) : null;
  if (path?.startsWith(`${userId}/`)) await supabase.storage.from(ATTACHMENTS).remove([path]).catch(() => null);
  return { ok: true, message: "Deleted for everyone." };
}

// ---- Blocking and reporting ----

/** Blocks or unblocks a colleague for the caller only: their messages leave the caller's view and neither can call the other. */
export async function setChatBlock(supabase: Client, userId: string, entry: { userId: string; blocked: boolean }): Promise<z.infer<typeof SetBlockOutput>> {
  await requireActiveStaff(supabase, userId);
  if (entry.userId === userId) return { ok: false, message: "You cannot block yourself.", blocked: false };
  const change = entry.blocked
    ? await supabase.from("chat_blocks").upsert({ blocker_id: userId, blocked_id: entry.userId }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true })
    : await supabase.from("chat_blocks").delete().eq("blocker_id", userId).eq("blocked_id", entry.userId);
  if (change.error) throw change.error;
  return { ok: true, message: entry.blocked ? "Blocked." : "Unblocked.", blocked: entry.blocked };
}

/** Records a report of someone else's message and tells the administrators, who review it. Reporting twice keeps the first report. */
export async function reportChatMessage(supabase: Client, userId: string, entry: { messageId: string; reason: ReportReason }): Promise<z.infer<typeof ReportMessageOutput>> {
  const me = await requireActiveStaff(supabase, userId);
  const message = await messageFor(supabase, userId, entry.messageId);
  const problem = reportProblem({ sender_id: message.sender_id, systemLine: message.sender_name === CALL_NOTE }, userId);
  if (problem) return { ok: false, message: problem };
  const words = messageText(message.type, message.content).slice(0, 500);
  const { error } = await supabase
    .from("message_reports")
    .upsert({ message_id: message.id, conversation_id: message.conversation_id ?? "", reporter_id: userId, reported_user_id: message.sender_id, reason: entry.reason, message_text: words }, { onConflict: "message_id,reporter_id", ignoreDuplicates: true });
  if (error) throw error;

  // The report is saved; telling the administrators never turns it into a failure.
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: admins } = await supabaseAdmin.from("employees").select("id, department, disabled, status, auth_user_id").in("role", ["Administrator", "Super Admin"]);
    const notices = (admins ?? [])
      .filter((admin) => admin.disabled !== true && admin.status === "Active" && admin.auth_user_id !== message.sender_id)
      .map((admin) => ({
        type: "chat_report",
        title: "Chat message reported",
        message: `${me.name} reported a chat message from ${message.sender_name ?? "a colleague"} as ${REPORT_REASON_LABEL[entry.reason].toLowerCase()}: "${words.slice(0, 200)}". Please review it within 24 hours.`,
        priority: "high",
        target_user_id: admin.id,
        target_department: admin.department,
        is_read: false,
      }));
    if (notices.length) {
      const told = await supabaseAdmin.from("notifications").insert(notices as never);
      if (told.error) console.error("Administrators not told of the chat report:", told.error.message);
    }
  } catch (error) {
    console.error("Administrators not told of the chat report:", error instanceof Error ? error.message : error);
  }
  return { ok: true, message: "Reported. An administrator will review it." };
}

// ---- Chat details ----

/** Who a chat is with, the caller's own choices for it, and how many files it holds. */
export async function chatInfo(supabase: Client, userId: string, id: string): Promise<z.infer<typeof ChatInfoOutput>> {
  const [, { conversation, people }, choices, staff, files, blocks] = await Promise.all([
    requireActiveStaff(supabase, userId),
    conversationFor(supabase, userId, id),
    chatChoices(supabase, userId, id),
    directory(supabase).catch((): Person[] => []),
    mediaRows(supabase, userId, id),
    blocksOf(supabase, userId),
  ]);
  const others = people.filter((person) => person !== userId);
  const group = conversation.type === "group";
  const [nameOf, seenBy, photoOf] = await Promise.all([names(supabase, people), group ? null : presence(supabase, others), staffPhotos(supabase, others)]);
  const staffOf = new Map(staff.map((person) => [person.userId, person]));
  const nameFor = (person: string) => nameOf.get(person) ?? staffOf.get(person)?.name ?? "Colleague";
  const one = !group && others.length === 1 ? (others[0] ?? null) : null;
  const seen = seenBy?.get(others[0] ?? "") ?? null;
  return {
    id,
    title: conversationTitle(conversation.type, conversation.name, others.map(nameFor)),
    group,
    otherUserId: one,
    photo: group ? null : (photoOf.get(others[0] ?? "") ?? null),
    status: group ? `${people.length} members` : (seen?.label ?? "last seen a while ago"),
    online: seen?.online ?? false,
    position: one ? (staffOf.get(one)?.position ?? "") : "",
    department: one ? (staffOf.get(one)?.department ?? "") : "",
    members: others.map((person) => ({ userId: person, name: nameFor(person), photo: photoOf.get(person) ?? null, position: staffOf.get(person)?.position ?? "", blocked: blocks.mine.has(person) })),
    blocked: !!one && blocks.mine.has(one),
    muted: choices.get(id)?.muted ?? false,
    media: files.length,
  };
}

const MEDIA_SIZE = 200;

/** The photos, documents and voice notes the caller can still see in a chat, newest first. */
async function mediaRows(supabase: Client, userId: string, id: string): Promise<MessageRow[]> {
  const [choices, { data, error }] = await Promise.all([
    chatChoices(supabase, userId, id),
    supabase.from("messages").select(MESSAGE_COLUMNS).eq("conversation_id", id).in("type", ["image", "file"]).order("created_at", { ascending: false }).limit(MEDIA_SIZE),
  ]);
  if (error) throw error;
  const rows = (data ?? []).filter((row) => afterClear(row.created_at, choices.get(id)?.clearedAt));
  const [hidden, blocks] = await Promise.all([hiddenIds(supabase, userId, rows.map((row) => row.id)), blocksOf(supabase, userId)]);
  return rows.filter((row) => !hidden.has(row.id) && !blocks.mine.has(row.sender_id ?? ""));
}

export async function chatMedia(supabase: Client, userId: string, id: string): Promise<z.infer<typeof ChatMediaOutput>> {
  const [, { people }] = await Promise.all([requireActiveStaff(supabase, userId), conversationFor(supabase, userId, id)]);
  const [rows, nameOf] = await Promise.all([mediaRows(supabase, userId, id), names(supabase, people)]);
  return {
    items: rows.map((row) => {
      const message = toMessage(row, userId, nameOf);
      const file = message.attachment;
      return { id: row.id, name: file?.name ?? "Document", image: file?.image ?? false, audio: file?.audio ?? false, size: file?.size ?? null, seconds: file?.seconds ?? null, at: message.at, mine: message.mine, sender: message.sender };
    }),
  };
}

/** Turns a chat's alerts off or on for the caller only. Calls still ring. */
export async function muteChat(supabase: Client, userId: string, entry: { id: string; muted: boolean }): Promise<z.infer<typeof ChatMuteOutput>> {
  await Promise.all([requireActiveStaff(supabase, userId), conversationFor(supabase, userId, entry.id)]);
  const { error } = await supabase.from("chat_preferences").upsert({ conversation_id: entry.id, user_id: userId, muted: entry.muted, updated_at: new Date().toISOString() }, { onConflict: "conversation_id,user_id" });
  if (error) throw error;
  return { ok: true, message: entry.muted ? "Muted." : "Alerts are on.", muted: entry.muted };
}

/** Empties a chat for the caller only: everything saved so far leaves their view and stays for the others. */
export async function clearChat(supabase: Client, userId: string, id: string): Promise<z.infer<typeof ClearChatOutput>> {
  await Promise.all([requireActiveStaff(supabase, userId), conversationFor(supabase, userId, id)]);
  const now = new Date().toISOString();
  const { error } = await supabase.from("chat_preferences").upsert({ conversation_id: id, user_id: userId, cleared_at: now, updated_at: now }, { onConflict: "conversation_id,user_id" });
  if (error) throw error;
  // What was cleared no longer counts as waiting to be read.
  await supabase.from("messages").update({ read_at: now }).eq("conversation_id", id).neq("sender_id", userId).is("read_at", null);
  return { ok: true, message: "Chat cleared for you." };
}

const SEARCH_SIZE = 50;

/** Written messages in one chat that contain the typed words, newest first, leaving out what the caller cleared or deleted. */
export async function searchChat(supabase: Client, userId: string, entry: { id: string; text: string }): Promise<z.infer<typeof ChatSearchOutput>> {
  const [, { people }, choices, { data, error }] = await Promise.all([
    requireActiveStaff(supabase, userId),
    conversationFor(supabase, userId, entry.id),
    chatChoices(supabase, userId, entry.id),
    supabase.from("messages").select(MESSAGE_COLUMNS).eq("conversation_id", entry.id).eq("type", "text").ilike("content", searchPattern(entry.text)).order("created_at", { ascending: false }).limit(SEARCH_SIZE + 1),
  ]);
  if (error) throw error;
  const found = (data ?? []).filter((row) => row.sender_name !== CALL_NOTE && afterClear(row.created_at, choices.get(entry.id)?.clearedAt));
  const [hidden, nameOf, blocks] = await Promise.all([hiddenIds(supabase, userId, found.map((row) => row.id)), names(supabase, people), blocksOf(supabase, userId)]);
  const rows = found.filter((row) => !hidden.has(row.id) && !blocks.mine.has(row.sender_id ?? "")).slice(0, SEARCH_SIZE);
  return {
    matches: rows.map((row) => {
      const message = toMessage(row, userId, nameOf);
      return { id: message.id, mine: message.mine, sender: message.sender, text: message.text, at: message.at };
    }),
    more: (data ?? []).length > SEARCH_SIZE,
  };
}

// ---- Calls ----

const CALL_COLUMNS = "id, caller_id, callee_id, call_type, status, started_at, answered_at, ended_at, caller_name";

// The connection details last a day; they are kept for a while so that a call does not wait on fetching them again.
const RELAY_KEPT_MS = 30 * 60_000;
let relayKept: { servers: IceServer[]; at: number } | null = null;

async function iceServers(supabase: Client): Promise<IceServer[]> {
  if (relayKept && Date.now() - relayKept.at < RELAY_KEPT_MS) return relayKept.servers;
  try {
    const { data } = await supabase.functions.invoke("get-ice-servers");
    const relay = Array.isArray(data?.iceServers) ? (data.iceServers as { urls?: unknown; username?: unknown; credential?: unknown }[]) : [];
    const servers = relay
      .map((server) => ({
        urls: (Array.isArray(server.urls) ? server.urls : [server.urls]).filter((url): url is string => typeof url === "string" && url.length > 0),
        ...(typeof server.username === "string" ? { username: server.username } : {}),
        ...(typeof server.credential === "string" ? { credential: server.credential } : {}),
      }))
      .filter((server) => server.urls.length > 0);
    const all = [...STUN, ...servers];
    if (servers.length > 0) relayKept = { servers: all, at: Date.now() };
    return all;
  } catch {
    // Without the relay a call can still connect on an open network.
    return relayKept?.servers ?? STUN;
  }
}

/** The connection details a phone keeps ready, so placing or answering a call does not wait for them. */
export async function callServers(supabase: Client, userId: string): Promise<z.infer<typeof CallServersOutput>> {
  await requireActiveStaff(supabase, userId);
  return { iceServers: await iceServers(supabase) };
}

const RING_HEAD_START_MS = 600;

/** How a call is placed or answered quickly: the phone has its connection details, and alerts leave after the answer. */
export interface CallHaste {
  /** The phone already holds the connection details, so none are fetched or returned. */
  ownServers?: boolean;
  /** Runs work after the caller has been answered. Without it the work is waited for, as before. */
  later?: ((work: Promise<unknown>) => void) | undefined;
}

/**
 * Rings the colleague's closed phone for a call the website placed, and stops it ringing once that caller has
 * given up. Only the caller may ask, and the colleague is read from the saved call, never from the request.
 */
export async function ringCallPhones(supabase: Client, userId: string, id: string): Promise<z.infer<typeof RingCallOutput>> {
  const row = await callRow(supabase, userId, id);
  if (row.caller_id !== userId) return { ok: false };
  const name = row.caller_name?.trim() || (await names(supabase, [userId])).get(userId) || "A colleague";
  // The website's caller gave up: a phone still ringing from its alert is told to stop.
  if (callerGaveUp(row)) {
    await pushToPeople([row.callee_id], { kind: "callOver", callId: row.id, from: name });
    return { ok: true };
  }
  if (row.status !== "ringing") return { ok: false };
  await pushToPeople([row.callee_id], { kind: "call", callId: row.id, from: name, video: row.call_type === "video", group: false });
  return { ok: true };
}

export async function callDesk(supabase: Client, userId: string): Promise<z.infer<typeof CallDeskOutput>> {
  await requireActiveStaff(supabase, userId);
  const { data, error } = await supabase.from("call_sessions").select(CALL_COLUMNS).or(`caller_id.eq.${userId},callee_id.eq.${userId}`).order("started_at", { ascending: false }).limit(50);
  if (error) throw error;
  const rows = data ?? [];
  const nameOf = await names(supabase, rows.map((row) => (row.caller_id === userId ? row.callee_id : row.caller_id)));
  return {
    calls: rows.map((row) => {
      const outgoing = row.caller_id === userId;
      const other = outgoing ? row.callee_id : row.caller_id;
      const state = callStateLabel(row, userId);
      return { video: row.call_type === "video", id: row.id, userId: other, name: nameOf.get(other) ?? (!outgoing && row.caller_name?.trim() ? row.caller_name.trim() : "Colleague"), outgoing, state: state.label, missed: state.missed, at: stamp(row.started_at) };
    }),
  };
}

/** The call ringing for this person right now, if any. Asked for every few seconds, so it stays one small read. */
export async function incomingCall(supabase: Client, userId: string, now: Date = new Date()): Promise<z.infer<typeof IncomingCallOutput>> {
  const { data, error } = await supabase
    .from("call_sessions")
    .select("id, caller_id, call_type, caller_name")
    .eq("callee_id", userId)
    .eq("status", "ringing")
    .gte("started_at", new Date(now.getTime() - RING_WINDOW_MS).toISOString())
    .order("started_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const row = data?.[0];
  if (!row) return { call: null, group: await incomingGroupCall(supabase, userId, now) };
  const name = row.caller_name?.trim() || (await names(supabase, [row.caller_id])).get(row.caller_id) || "A colleague";
  return { call: { id: row.id, callerId: row.caller_id, name, video: row.call_type === "video" }, group: null };
}

/**
 * Whether a colleague can be rung at all. Asked with the server's own key, because nobody may read a colleague's
 * devices; it answers one word. A failed read is null, and the call then goes ahead as before.
 */
export async function callReach(other: string): Promise<CallReach | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("staff_call_reach" as never, { _user_id: other } as never);
    return error ? null : asCallReach(data);
  } catch {
    return null;
  }
}

/** For the website's caller: the same answer, with the words to show when the colleague is offline. */
export async function callReachFor(supabase: Client, userId: string, other: string): Promise<z.infer<typeof CallReachOutput>> {
  const [, person, reach] = await Promise.all([requireActiveStaff(supabase, userId), colleague(supabase, userId, other), callReach(other)]);
  return { reach, message: reach === "offline" ? offlineCallWords(person.name) : null };
}

/**
 * Texts a colleague about a call: one coming in while they are away from the app, or one they missed. It goes through
 * the existing text service as the caller, so its rules and records stay the single set; a text that cannot be
 * sent never fails or holds up the call.
 */
async function sendCallText(supabase: Client, callee: string, kind: CallTextKind, callerName: string) {
  try {
    const { data: person } = await supabase.from("employees").select("name, phone").eq("auth_user_id", callee).maybeSingle();
    if (!person?.phone) return;
    await supabase.functions.invoke("send-sms", {
      body: { phone: person.phone, message: callTextWords(kind, callerName), userName: person.name, messageType: kind === "incoming" ? "incoming_call" : "missed_call" },
    });
  } catch {
    // The call and its record stand without the text.
  }
}

export async function placeCall(
  supabase: Client,
  userId: string,
  other: string,
  now: Date = new Date(),
  video = false,
  reachOf: (other: string) => Promise<CallReach | null> = callReach,
  haste: CallHaste = {},
): Promise<z.infer<typeof PlaceCallOutput>> {
  const kind = video ? "video" : "audio";
  const since = new Date(now.getTime() - RING_WINDOW_MS).toISOString();
  // The three checks are asked for together, so the colleague's phone starts ringing sooner; all must pass before anything is saved.
  const [me, person, { data: ringing, error: busyError }, reach, blocks] = await Promise.all([
    requireActiveStaff(supabase, userId),
    colleague(supabase, userId, other),
    supabase.from("call_sessions").select("id").or(`caller_id.eq.${userId},callee_id.eq.${userId}`).eq("status", "ringing").gte("started_at", since).limit(1),
    reachOf(other),
    blocksOf(supabase, userId),
  ]);
  const none = { callId: null, me: userId, name: person.name, iceServers: [] };
  if (busyError) throw busyError;
  // A block stops calls both ways; nothing rings and nothing is written down.
  if (blocks.mine.has(other)) return { ok: false, message: `You blocked ${person.name}. Unblock them in the chat's details to call them.`, ...none };
  if (blocks.me.has(other)) return { ok: false, message: `${person.name} cannot be reached right now.`, ...none };
  if (ringing && ringing.length > 0) return { ok: false, message: "You already have a call ringing. Finish it first.", ...none };

  // Signed in nowhere: nothing can ring, so the caller is told at once instead of waiting through a ring.
  // The try is still written down as a missed call, so the colleague sees it when they are back.
  if (reach === "offline") {
    try {
      const tried = await supabase.from("call_sessions").insert({ caller_id: userId, callee_id: other, call_type: kind, status: "missed", caller_name: me.name, ended_at: now.toISOString() }).select(CALL_COLUMNS).single();
      if (!tried.error && tried.data) await noteCall(supabase, userId, tried.data);
    } catch {
      // The caller is told either way.
    }
    // Nothing could ring, so the colleague is texted that they missed a call; the caller's answer does not wait for it.
    const text = sendCallText(supabase, other, "missed", me.name);
    if (haste.later) haste.later(text);
    else await text;
    return { ok: false, offline: true, message: offlineCallWords(person.name), ...none };
  }

  const { data: saved, error } = await supabase.from("call_sessions").insert({ caller_id: userId, callee_id: other, call_type: kind, status: "ringing", caller_name: me.name }).select("id").single();
  if (error) throw error;

  // Rings a phone whose app is closed, where push delivery is set up; the call goes ahead without it.
  // The caller is not kept waiting for the rings to leave where the server can send them after answering.
  const rings = Promise.allSettled([
    supabase.functions.invoke("send-call-push", { body: { callId: saved.id, conversationId: null, callerName: me.name, callerId: userId, kind, calleeUserIds: [other] } }),
    pushToPeople([other], { kind: "call", callId: saved.id, from: me.name, video, group: false }),
    // Away from the app: a text goes out with the ring, in case the alert is not seen.
    callTextOnPlace(reach) === "incoming" ? sendCallText(supabase, other, "incoming", me.name) : null,
  ]);
  if (haste.later) haste.later(rings);
  // Even then the rings get a short head start, so they are on their way before the caller is answered.
  const sent = haste.later ? Promise.race([rings, new Promise((done) => setTimeout(done, RING_HEAD_START_MS))]) : rings;
  const [servers] = await Promise.all([haste.ownServers ? Promise.resolve<IceServer[]>([]) : iceServers(supabase), sent]);
  return { ok: true, message: "Calling.", callId: saved.id, me: userId, name: person.name, iceServers: servers, ...(reach ? { reach } : {}) };
}

async function callRow(supabase: Client, userId: string, id: string) {
  const { data, error } = await supabase.from("call_sessions").select(CALL_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data || (data.caller_id !== userId && data.callee_id !== userId)) throw apiError(404, "This call was not found.");
  return data;
}

export async function answerCall(supabase: Client, userId: string, id: string, ownServers = false): Promise<z.infer<typeof AnswerCallOutput>> {
  const [, row] = await Promise.all([requireActiveStaff(supabase, userId), callRow(supabase, userId, id)]);
  const refused = (message: string) => ({ ok: false, message, me: userId, iceServers: [] });
  if (row.callee_id !== userId) return refused("Only the person being called can answer.");
  // Saved only while it still rings, so a call the caller gave up on is never brought back.
  const { data: answered, error } = await supabase.from("call_sessions").update({ status: "active", answered_at: new Date().toISOString() }).eq("id", id).eq("status", "ringing").select("id");
  if (error) throw error;
  if (!answered || answered.length === 0) return refused("This call has already ended.");
  return { ok: true, message: "Answered.", me: userId, iceServers: ownServers ? [] : await iceServers(supabase) };
}

export async function callState(supabase: Client, userId: string, id: string): Promise<z.infer<typeof CallStateOutput>> {
  const row = await callRow(supabase, userId, id);
  // A call nobody closed (the caller lost the connection, or shut the app or the page) stops ringing here.
  if (ringIsStale(row)) return { status: "missed", over: true };
  return { status: row.status, over: callIsOver(row.status) };
}

/** Writes the finished call into the two people's conversation once, as the caller's website does. */
async function noteCall(supabase: Client, userId: string, row: { caller_id: string; callee_id: string; call_type: string; status: string; started_at: string; answered_at: string | null; ended_at: string | null }) {
  const conversationId = await directConversation(supabase, userId, row.callee_id);
  const { data: already } = await supabase.from("messages").select("id").eq("conversation_id", conversationId).eq("sender_id", userId).eq("sender_name", CALL_NOTE).gte("created_at", row.started_at).limit(1);
  if (already && already.length > 0) return;
  await supabase.from("messages").insert({ conversation_id: conversationId, sender_id: userId, sender_name: CALL_NOTE, content: callLogLabel(row.call_type, callLogOutcome(row), callSeconds(row)), type: "text" });
}

export async function finishCall(supabase: Client, userId: string, entry: { id: string; outcome: CallOutcome }): Promise<z.infer<typeof FinishCallOutput>> {
  let row = await callRow(supabase, userId, entry.id);
  const decided = callFinish(row, userId, entry.outcome);
  if ("problem" in decided) return { ok: false, message: decided.problem };
  if (decided.change) {
    const { data: saved, error } = await supabase
      .from("call_sessions")
      .update({ status: decided.change, ended_at: new Date().toISOString() })
      .eq("id", entry.id)
      .in("status", ["ringing", "active"])
      .select(CALL_COLUMNS);
    if (error) throw error;
    // Someone else closed it in the same moment: their saved outcome stands.
    row = saved?.[0] ?? (await callRow(supabase, userId, entry.id));
    // The caller gave up on a call nobody answered: a phone still ringing from its alert is told to stop.
    if (saved?.[0] && row.caller_id === userId && !row.answered_at) {
      const name = row.caller_name?.trim() || "A colleague";
      await pushToPeople([row.callee_id], { kind: "callOver", callId: row.id, from: name });
    }
    // A call that rang in the open app and was not answered leaves a missed-call text; an away phone was texted when it rang.
    if (saved?.[0] && !row.answered_at && row.status !== "declined") {
      const kind = callTextOnMiss(row, await callReach(row.callee_id).catch(() => null));
      if (kind) await sendCallText(supabase, row.callee_id, kind, row.caller_name?.trim() || "A colleague");
    }
  }
  if (row.caller_id === userId) {
    try {
      await noteCall(supabase, userId, row);
    } catch {
      // The call itself is closed; a missing line in the conversation is not worth failing for.
    }
  }
  return { ok: true, message: "Call closed." };
}

// ---- Group calls ----

const GROUP_COLUMNS = "id, host_id, call_type, title, status, conversation_id, started_at";

/** The website's group calls: one saved call, one row per invited person; each device then connects to the others directly. */
export async function startGroupCall(
  supabase: Client,
  userId: string,
  entry: { userIds: string[]; video: boolean; conversationId?: string | undefined },
): Promise<z.infer<typeof GroupCallOutput>> {
  const me = await requireActiveStaff(supabase, userId);
  const none = { callId: null, me: userId, myName: me.name, title: "Group call", video: entry.video, iceServers: [], people: [] };
  const problem = groupCallProblem(userId, entry.userIds);
  if (problem) return { ok: false, message: problem, ...none };
  const staff = await directory(supabase);
  const invited = [...new Set(entry.userIds.filter((id) => id !== userId))].map((id) => staff.find((person) => person.userId === id));
  if (invited.some((person) => !person)) return { ok: false, message: "One of the people chosen is not on the active staff list.", ...none };
  const people = invited.filter((person): person is Person => !!person).map((person) => ({ userId: person.userId, name: person.name }));

  let title: string | null = null;
  if (entry.conversationId) {
    const { conversation } = await conversationFor(supabase, userId, entry.conversationId);
    title = conversation.type === "group" ? (conversation.name?.trim() ?? null) : null;
  }

  const type = entry.video ? "video" : "audio";
  const { data: call, error } = await supabase
    .from("group_calls")
    .insert({ host_id: userId, call_type: type, title, conversation_id: entry.conversationId ?? null, status: "ringing" })
    .select("id")
    .single();
  if (error) throw error;
  const { error: inviteError } = await supabase.from("group_call_participants").insert([
    { call_id: call.id, user_id: userId, status: "joined", joined_at: new Date().toISOString() },
    ...people.map((person) => ({ call_id: call.id, user_id: person.userId, status: "ringing" })),
  ]);
  if (inviteError) {
    await supabase.from("group_calls").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", call.id);
    return { ok: false, message: "The people chosen could not be invited. Try again.", ...none };
  }
  const [, , , servers] = await Promise.all([
    supabase.from("group_calls").update({ status: "active" }).eq("id", call.id),
    supabase.functions
      .invoke("send-call-push", { body: { callId: call.id, conversationId: entry.conversationId ?? null, callerName: me.name, callerId: userId, kind: type, calleeUserIds: people.map((person) => person.userId) } })
      .catch(() => undefined),
    pushToPeople(people.map((person) => person.userId), { kind: "call", callId: call.id, from: me.name, video: entry.video, group: true }),
    iceServers(supabase),
  ]);
  return { ok: true, message: "Calling.", callId: call.id, me: userId, myName: me.name, title: title ?? "Group call", video: entry.video, iceServers: servers, people };
}

async function groupCallRow(supabase: Client, id: string) {
  // The saved records show a group call only to its host and the people invited to it.
  const { data, error } = await supabase.from("group_calls").select(GROUP_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "This call was not found.");
  return data;
}

async function groupPeople(supabase: Client, userId: string, id: string) {
  const { data, error } = await supabase.from("group_call_participants").select("user_id, status").eq("call_id", id);
  if (error) throw error;
  const rows = (data ?? []).filter((row) => row.user_id !== userId);
  const nameOf = await names(supabase, rows.map((row) => row.user_id));
  return rows.map((row) => ({ userId: row.user_id, name: nameOf.get(row.user_id) ?? "Colleague", joined: row.status === "joined" }));
}

/** The group call this person has been invited to and not yet answered, while it is still going. */
async function incomingGroupCall(supabase: Client, userId: string, now: Date) {
  const { data, error } = await supabase
    .from("group_call_participants")
    .select("call_id, created_at")
    .eq("user_id", userId)
    .eq("status", "ringing")
    .gte("created_at", new Date(now.getTime() - GROUP_RING_WINDOW_MS).toISOString())
    .order("created_at", { ascending: false })
    .limit(1);
  if (error || !data?.[0]) return null;
  const { data: call } = await supabase.from("group_calls").select(GROUP_COLUMNS).eq("id", data[0].call_id).maybeSingle();
  if (!call || call.status === "ended") return null;
  const name = (await names(supabase, [call.host_id])).get(call.host_id) ?? "A colleague";
  return { id: call.id, hostId: call.host_id, name, title: call.title?.trim() || null, video: call.call_type === "video" };
}

export async function joinGroupCall(supabase: Client, userId: string, id: string): Promise<z.infer<typeof GroupCallOutput>> {
  const me = await requireActiveStaff(supabase, userId);
  const call = await groupCallRow(supabase, id);
  const video = call.call_type === "video";
  const none = { callId: null, me: userId, myName: me.name, title: call.title?.trim() || "Group call", video, iceServers: [], people: [] };
  if (call.status === "ended") return { ok: false, message: "This call has already ended.", ...none };
  // Only someone invited has a row to mark; nobody adds themselves to a call.
  const { data: joined, error } = await supabase
    .from("group_call_participants")
    .update({ status: "joined", joined_at: new Date().toISOString(), left_at: null })
    .eq("call_id", id)
    .eq("user_id", userId)
    .select("id");
  if (error) throw error;
  if (!joined || joined.length === 0) return { ok: false, message: "You were not invited to this call.", ...none };
  const people = (await groupPeople(supabase, userId, id)).map(({ userId: person, name }) => ({ userId: person, name }));
  return { ok: true, message: "Joined.", ...none, callId: id, iceServers: await iceServers(supabase), people };
}

export async function groupCallState(supabase: Client, userId: string, id: string): Promise<z.infer<typeof GroupCallStateOutput>> {
  const call = await groupCallRow(supabase, id);
  return { over: call.status === "ended", people: await groupPeople(supabase, userId, id) };
}

/** Leaving or declining a group call. The call closes for everyone once nobody is left in it. */
export async function leaveGroupCall(supabase: Client, userId: string, entry: { id: string; outcome: "left" | "declined" }): Promise<z.infer<typeof FinishCallOutput>> {
  const call = await groupCallRow(supabase, entry.id);
  const now = new Date().toISOString();
  const change = entry.outcome === "declined" ? { status: "declined" } : { status: "left", left_at: now };
  const { error } = await supabase.from("group_call_participants").update(change).eq("call_id", entry.id).eq("user_id", userId);
  if (error) throw error;
  if (call.status !== "ended") {
    const { data: still } = await supabase.from("group_call_participants").select("user_id").eq("call_id", entry.id).eq("status", "joined").limit(1);
    // Only the host's records may close the call; for anyone else this changes nothing and the host's device closes it.
    if (still && still.length === 0) {
      const { data: closed } = await supabase.from("group_calls").update({ status: "ended", ended_at: now }).eq("id", entry.id).eq("host_id", userId).neq("status", "ended").select("id");
      // The host gave up before these people answered: a phone still ringing from its alert is told to stop.
      if (closed && closed.length > 0) {
        try {
          const { data: ringing } = await supabase.from("group_call_participants").select("user_id").eq("call_id", entry.id).eq("status", "ringing");
          const people = (ringing ?? []).map((row) => row.user_id).filter((person) => person !== userId);
          if (people.length > 0) await pushToPeople(people, { kind: "callOver", callId: entry.id, from: (await names(supabase, [userId])).get(userId) ?? "A colleague" });
        } catch {
          // Leaving the call stands; those phones stop at the end of their ring.
        }
      }
    }
  }
  return { ok: true, message: entry.outcome === "declined" ? "Declined." : "You left the call." };
}
