// Messages and voice calls for the phone. Every read and save runs as the signed-in caller against the same
// conversations, messages and call records the website uses, so the two never hold separate histories and the
// existing access rules decide who sees what.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type {
  AnswerCallOutput,
  CallDeskOutput,
  CallStateOutput,
  ChatDeskOutput,
  ChatPeopleOutput,
  ChatThreadOutput,
  FinishCallOutput,
  IncomingCallOutput,
  OpenChatOutput,
  PlaceCallOutput,
  SendMessageOutput,
} from "./api-schemas/chat";
import { requireActiveStaff } from "./staff-home.server";
import {
  callFinish,
  callIsOver,
  callLogLabel,
  callLogOutcome,
  callSeconds,
  callStateLabel,
  conversationTitle,
  messageProblem,
  messageText,
  RING_WINDOW_MS,
  type CallOutcome,
} from "./staffChat";

type Client = SupabaseClient<Database>;
type IceServer = z.infer<typeof PlaceCallOutput>["iceServers"][number];
const THREAD_SIZE = 100;
// The name the website gives the line a finished call leaves in a conversation.
const CALL_NOTE = "Call";
const STUN: IceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];

const stamp = (value: string) => new Date(value).toISOString();

interface Person {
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
    people.push({ userId: row.auth_user_id, name: (row.name ?? "").trim() || "Colleague", department: row.department ?? "", position: row.job_position ?? "" });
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

async function myConversationIds(supabase: Client, userId: string): Promise<string[]> {
  const { data, error } = await supabase.from("conversation_participants").select("conversation_id").eq("user_id", userId);
  if (error) throw error;
  return [...new Set((data ?? []).map((row) => row.conversation_id).filter((id): id is string => !!id))];
}

/** How many messages from other people the caller has not read. */
export async function chatSummary(supabase: Client, userId: string): Promise<{ unread: number }> {
  const ids = await myConversationIds(supabase, userId);
  if (ids.length === 0) return { unread: 0 };
  const { count, error } = await supabase.from("messages").select("id", { count: "exact", head: true }).in("conversation_id", ids).neq("sender_id", userId).is("read_at", null);
  if (error) throw error;
  return { unread: count ?? 0 };
}

export async function chatDesk(supabase: Client, userId: string): Promise<z.infer<typeof ChatDeskOutput>> {
  await requireActiveStaff(supabase, userId);
  const ids = await myConversationIds(supabase, userId);
  if (ids.length === 0) return { unread: 0, conversations: [] };

  const [conversations, members, recent, unreadRows] = await Promise.all([
    supabase.from("conversations").select("id, name, type, updated_at").in("id", ids),
    supabase.from("conversation_participants").select("conversation_id, user_id").in("conversation_id", ids),
    supabase.from("messages").select("conversation_id, sender_id, sender_name, content, type, created_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(1000),
    supabase.from("messages").select("conversation_id").in("conversation_id", ids).neq("sender_id", userId).is("read_at", null).limit(5000),
  ]);
  for (const result of [conversations, members, recent, unreadRows]) if (result.error) throw result.error;

  const memberRows = members.data ?? [];
  const nameOf = await names(supabase, memberRows.map((row) => row.user_id).filter((id): id is string => !!id));

  const newest = new Map<string, NonNullable<typeof recent.data>[number]>();
  for (const row of recent.data ?? []) if (row.conversation_id && !newest.has(row.conversation_id)) newest.set(row.conversation_id, row);
  // A quiet conversation whose last message is older than the newest thousand is looked up on its own.
  if ((recent.data ?? []).length === 1000) {
    const quiet = ids.filter((id) => !newest.has(id));
    const found = await Promise.all(
      quiet.map((id) => supabase.from("messages").select("conversation_id, sender_id, sender_name, content, type, created_at").eq("conversation_id", id).order("created_at", { ascending: false }).limit(1)),
    );
    for (const result of found) if (result.data?.[0]?.conversation_id) newest.set(result.data[0].conversation_id, result.data[0]);
  }

  const unread = new Map<string, number>();
  for (const row of unreadRows.data ?? []) if (row.conversation_id) unread.set(row.conversation_id, (unread.get(row.conversation_id) ?? 0) + 1);

  // The messages have now reached this phone: the website shows that to the sender as two ticks.
  await supabase.from("messages").update({ delivered_at: new Date().toISOString() }).in("conversation_id", ids).neq("sender_id", userId).is("delivered_at", null);

  const list = (conversations.data ?? []).map((row) => {
    const people = memberRows.filter((member) => member.conversation_id === row.id);
    const others = people.filter((member) => member.user_id !== userId).map((member) => nameOf.get(member.user_id ?? "") ?? "Colleague");
    const last = newest.get(row.id);
    const group = row.type === "group";
    const words = last ? messageText(last.type, last.content) : "";
    const from = last && group && last.sender_id !== userId && last.sender_name !== CALL_NOTE ? `${last.sender_name ?? nameOf.get(last.sender_id ?? "") ?? "Colleague"}: ` : last?.sender_id === userId && last.sender_name !== CALL_NOTE ? "You: " : "";
    return {
      id: row.id,
      title: conversationTitle(row.type, row.name, others),
      group,
      members: people.length,
      preview: last ? `${from}${words}`.slice(0, 160) : "No messages yet",
      lastAt: last ? stamp(last.created_at) : null,
      unread: unread.get(row.id) ?? 0,
      sort: last ? Date.parse(last.created_at) : Date.parse(row.updated_at),
    };
  });
  list.sort((a, b) => b.sort - a.sort);
  return { unread: [...unread.values()].reduce((sum, value) => sum + value, 0), conversations: list.map(({ sort: _sort, ...rest }) => rest) };
}

type MessageRow = { id: string; sender_id: string | null; sender_name: string | null; content: string; type: string; created_at: string; read_at: string | null };

function toMessage(row: MessageRow, userId: string, nameOf: Map<string, string>) {
  const note = row.sender_name === CALL_NOTE;
  return {
    id: row.id,
    mine: row.sender_id === userId,
    sender: note ? "" : (nameOf.get(row.sender_id ?? "") ?? row.sender_name ?? "Colleague"),
    text: messageText(row.type, row.content),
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
  await requireActiveStaff(supabase, userId);
  const { conversation, people } = await conversationFor(supabase, userId, id);
  const { data, error } = await supabase
    .from("messages")
    .select("id, sender_id, sender_name, content, type, created_at, read_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: false })
    .limit(THREAD_SIZE + 1);
  if (error) throw error;
  const rows = (data ?? []).slice(0, THREAD_SIZE).reverse();
  const nameOf = await names(supabase, people);
  const others = people.filter((person) => person !== userId);

  // Opening the conversation reads it, as on the website.
  const now = new Date().toISOString();
  if (rows.some((row) => row.sender_id !== userId && !row.read_at)) {
    await supabase.from("messages").update({ read_at: now }).eq("conversation_id", id).neq("sender_id", userId).is("read_at", null);
  }
  await supabase.from("conversation_participants").update({ last_read_at: now }).eq("conversation_id", id).eq("user_id", userId);

  const group = conversation.type === "group";
  return {
    id,
    title: conversationTitle(conversation.type, conversation.name, others.map((person) => nameOf.get(person) ?? "Colleague")),
    group,
    otherUserId: !group && others.length === 1 ? (others[0] ?? null) : null,
    messages: rows.map((row) => toMessage(row, userId, nameOf)),
    older: (data ?? []).length > THREAD_SIZE,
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

export async function sendChatMessage(supabase: Client, userId: string, entry: { id: string; text: string }): Promise<z.infer<typeof SendMessageOutput>> {
  const me = await requireActiveStaff(supabase, userId);
  const problem = messageProblem(entry.text);
  if (problem) return { ok: false, message: problem, sent: null };
  const { people } = await conversationFor(supabase, userId, entry.id);

  const { data: saved, error } = await supabase
    .from("messages")
    .insert({ conversation_id: entry.id, sender_id: userId, sender_name: me.name, content: entry.text.trim(), type: "text" })
    .select("id, sender_id, sender_name, content, type, created_at, read_at")
    .single();
  if (error) throw error;

  // The message is saved; a text or an ordering update that fails never turns it into a failure.
  try {
    await textFirstUnread(supabase, entry.id, saved, me.name, people.filter((person) => person !== userId));
    await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", entry.id);
  } catch {
    // Nothing to undo.
  }
  return { ok: true, message: "Sent.", sent: toMessage(saved, userId, new Map([[userId, me.name]])) };
}

export async function chatPeople(supabase: Client, userId: string, search?: string): Promise<z.infer<typeof ChatPeopleOutput>> {
  await requireActiveStaff(supabase, userId);
  const wanted = (search ?? "").trim().toLowerCase();
  const people = (await directory(supabase)).filter((person) => person.userId !== userId);
  return { people: wanted ? people.filter((person) => `${person.name} ${person.department} ${person.position}`.toLowerCase().includes(wanted)) : people };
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

// ---- Voice calls ----

const CALL_COLUMNS = "id, caller_id, callee_id, call_type, status, started_at, answered_at, ended_at, caller_name";

async function iceServers(supabase: Client): Promise<IceServer[]> {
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
    return [...STUN, ...servers];
  } catch {
    // Without the relay a call can still connect on an open network.
    return STUN;
  }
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
      return { id: row.id, userId: other, name: nameOf.get(other) ?? (!outgoing && row.caller_name?.trim() ? row.caller_name.trim() : "Colleague"), outgoing, state: state.label, missed: state.missed, at: stamp(row.started_at) };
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
  if (!row) return { call: null };
  const name = row.caller_name?.trim() || (await names(supabase, [row.caller_id])).get(row.caller_id) || "A colleague";
  return { call: { id: row.id, callerId: row.caller_id, name, video: row.call_type === "video" } };
}

export async function placeCall(supabase: Client, userId: string, other: string, now: Date = new Date()): Promise<z.infer<typeof PlaceCallOutput>> {
  const me = await requireActiveStaff(supabase, userId);
  const person = await colleague(supabase, userId, other);
  const none = { callId: null, me: userId, name: person.name, iceServers: [] };

  const since = new Date(now.getTime() - RING_WINDOW_MS).toISOString();
  const { data: ringing, error: busyError } = await supabase.from("call_sessions").select("id").or(`caller_id.eq.${userId},callee_id.eq.${userId}`).eq("status", "ringing").gte("started_at", since).limit(1);
  if (busyError) throw busyError;
  if (ringing && ringing.length > 0) return { ok: false, message: "You already have a call ringing. Finish it first.", ...none };

  const { data: saved, error } = await supabase.from("call_sessions").insert({ caller_id: userId, callee_id: other, call_type: "audio", status: "ringing", caller_name: me.name }).select("id").single();
  if (error) throw error;

  // Rings a phone whose app is closed, where push delivery is set up; the call goes ahead without it.
  await supabase.functions.invoke("send-call-push", { body: { callId: saved.id, conversationId: null, callerName: me.name, callerId: userId, kind: "audio", calleeUserIds: [other] } }).catch(() => undefined);
  return { ok: true, message: "Calling.", callId: saved.id, me: userId, name: person.name, iceServers: await iceServers(supabase) };
}

async function callRow(supabase: Client, userId: string, id: string) {
  const { data, error } = await supabase.from("call_sessions").select(CALL_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data || (data.caller_id !== userId && data.callee_id !== userId)) throw apiError(404, "This call was not found.");
  return data;
}

export async function answerCall(supabase: Client, userId: string, id: string): Promise<z.infer<typeof AnswerCallOutput>> {
  await requireActiveStaff(supabase, userId);
  const row = await callRow(supabase, userId, id);
  const refused = (message: string) => ({ ok: false, message, me: userId, iceServers: [] });
  if (row.callee_id !== userId) return refused("Only the person being called can answer.");
  // Saved only while it still rings, so a call the caller gave up on is never brought back.
  const { data: answered, error } = await supabase.from("call_sessions").update({ status: "active", answered_at: new Date().toISOString() }).eq("id", id).eq("status", "ringing").select("id");
  if (error) throw error;
  if (!answered || answered.length === 0) return refused("This call has already ended.");
  return { ok: true, message: "Answered.", me: userId, iceServers: await iceServers(supabase) };
}

export async function callState(supabase: Client, userId: string, id: string): Promise<z.infer<typeof CallStateOutput>> {
  const row = await callRow(supabase, userId, id);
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
