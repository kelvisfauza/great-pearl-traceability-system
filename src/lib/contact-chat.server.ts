// The Contact us chat on the sign-in screens. Nobody is signed in, so every step runs with the server key and a
// visitor reaches only the one conversation whose private key their device holds. Starting a conversation tells
// the assistant first; the administrators are told (an in-system notification and one email each, never a text)
// when the assistant cannot answer or the visitor asks for a person.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { ContactChatOutput } from "./api-schemas/contact-chat";
import type { Turn } from "./contact-chat-assistant.server";
import {
  ASSISTANT_ANSWERS_MAX, ASSISTANT_NAME, asksForPerson, CHATS_PER_HOUR, cleanEmail, cleanMessage, cleanName, closingEmail, detailsProblem, fallbackSummary, firstName,
  HANDOVER_NOTICE, messageProblem, MESSAGES_PER_CHAT, MESSAGES_PER_TEN_MINUTES, ticketNumber, type CloseReason,
} from "./contactChat";

type Answer = z.input<typeof ContactChatOutput>;
// The tables are newer than the generated types.
type Loose = SupabaseClient;

async function admin(): Promise<Loose> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Loose;
}

const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer | Uint8Array) => [...new Uint8Array(bytes as ArrayBuffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha = async (value: string) => hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const refused = (message: string): Answer => ({ ok: false, message, chatId: null, token: null, status: null, messages: [], stage: null, ticket: null });
const NOT_FOUND = "This conversation could not be found. Start a new one.";
const BUSY = "You have sent a lot in a short time. Please wait a few minutes and try again.";

function callerAddress(request: Request): string {
  const forwarded = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "";
  return forwarded.split(",")[0]?.trim() || "unknown";
}

interface ChatRow { id: string; token_hash: string; status: string; stage: string }

async function findChat(db: Loose, chatId: string, token: string): Promise<ChatRow | null> {
  if (!UUID.test(chatId) || token.length < 20) return null;
  const { data, error } = await db.from("contact_chats").select("id, token_hash, status, stage").eq("id", chatId).maybeSingle();
  if (error) throw error;
  const row = data as ChatRow | null;
  return row && row.token_hash === (await sha(`${row.id}:${token}`)) ? row : null;
}

interface MessageRow { id: string; sender: string; admin_name: string | null; body: string; created_at: string; event: string | null }

async function readMessages(db: Loose, chatId: string): Promise<MessageRow[]> {
  const { data, error } = await db.from("contact_chat_messages").select("id, sender, admin_name, body, created_at, event").eq("chat_id", chatId).order("created_at", { ascending: true }).limit(MESSAGES_PER_CHAT + 80);
  if (error) throw error;
  return (data ?? []) as MessageRow[];
}

const stageOf = (value: string) => (value === "assistant" || value === "waiting" ? value : ("joined" as const));

/** The conversation as the visitor sees it. The stage and status are read fresh, since the team may have joined or ended it. */
async function conversation(db: Loose, chat: ChatRow, token: string | null): Promise<Answer> {
  const [rows, now] = await Promise.all([readMessages(db, chat.id), db.from("contact_chats").select("status, stage").eq("id", chat.id).maybeSingle()]);
  const current = (now.data as { status: string; stage: string } | null) ?? chat;
  return {
    ok: true,
    message: null,
    chatId: chat.id,
    token,
    status: current.status === "closed" ? "closed" : "open",
    stage: stageOf(current.stage),
    ticket: ticketNumber(chat.id),
    messages: rows.map((row) => ({
      id: row.id,
      from: row.sender === "visitor" ? ("you" as const) : ("team" as const),
      name: row.sender === "admin" ? firstName(row.admin_name) : row.sender === "bot" ? ASSISTANT_NAME : null,
      text: row.body,
      at: new Date(row.created_at).toISOString(),
      kind: row.sender === "system" ? ("notice" as const) : ("message" as const),
    })),
  };
}

const turnsOf = (rows: MessageRow[]): Turn[] =>
  rows.filter((row) => row.sender !== "system").map((row) => ({ who: row.sender === "visitor" ? ("visitor" as const) : row.sender === "bot" ? ("assistant" as const) : ("team" as const), text: row.body }));

const SITE = "https://greatpearlcoffeesystem.site";

/**
 * Tells every active administrator that someone is waiting: a notification inside the system and an email each.
 * No text is sent. The email is keyed on the conversation, so a repeat call cannot send it twice. A failure
 * never stops the chat.
 */
async function tellAdministrators(db: Loose, chatId: string, name: string, email: string, source: string, firstMessage: string) {
  try {
    const { data } = await db.from("employees").select("auth_user_id, email, name").in("role", ["Admin", "Administrator", "Super Admin", "Managing Director"]).eq("status", "Active").or("disabled.is.null,disabled.eq.false");
    const people = (data ?? []) as { auth_user_id: string | null; email: string | null; name: string | null }[];
    const where = source === "phone" ? "phone app" : "website";
    const targets = [...new Set(people.map((row) => row.auth_user_id).filter((id): id is string => Boolean(id)))];
    const inbox = targets.length
      ? db.from("notifications").insert(
          targets.map((target) => ({
            title: "New contact chat",
            message: `${name} (${email}) is asking for help from the ${where} sign-in screen. Open Contact chats in the admin menu to reply.`,
            type: "contact_chat",
            priority: "high",
            target_user_id: target,
          })),
        )
      : Promise.resolve(null);

    // The visitor's words go in as plain lines: a "|" would otherwise be laid out as a table.
    const said = firstMessage.replace(/\|/g, "/").slice(0, 600);
    const addresses = new Map<string, string>();
    for (const row of people) {
      const address = row.email?.trim().toLowerCase();
      if (address && !addresses.has(address)) addresses.set(address, row.name?.trim() || "Administrator");
    }
    const { trustedInvoke } = await import("./edge-internal.server");
    const mails = [...addresses].map(([address, adminName]) =>
      trustedInvoke("send-transactional-email", {
        templateName: "general-notification",
        recipientEmail: address,
        idempotencyKey: `contact-chat-${chatId}-${address}`,
        skipSms: true,
        templateData: {
          title: "New Contact us chat",
          recipientName: adminName,
          message: [`${name} is asking for help from the ${where} sign-in screen and is waiting for a reply.`, `Name | ${name}`, `Email | ${email}`, "Their message:", said, "Reply from Contact Chats in the admin menu. The first administrator to reply is shown as handling it."].join("\n"),
          ctaUrl: `${SITE}/admin/contact-chats`,
          ctaLabel: "Open Contact Chats",
        },
      }),
    );
    const [, ...sent] = await Promise.all([inbox, ...mails]);
    const missed = sent.filter((mail) => !mail.ok || mail.data?.["ok"] === false).length;
    if (missed) console.error(`Contact chat: ${missed} of ${sent.length} administrator emails were not sent`);
  } catch (error) {
    console.error("Contact chat: administrators were not told:", (error as Error)?.message);
  }
}

interface Visitor { name: string; email: string; source: string }

/**
 * Brings in the team: the chat moves from the assistant to waiting, the visitor reads that the team was asked,
 * and the administrators are told. Only the call that moves the stage tells them, so it happens once per chat.
 */
async function handOver(db: Loose, chatId: string, visitor: Visitor, firstMessage: string) {
  const moved = await db.from("contact_chats").update({ stage: "waiting", updated_at: new Date().toISOString() }).eq("id", chatId).eq("stage", "assistant").eq("status", "open").select("id");
  if (moved.error) throw moved.error;
  if (!moved.data?.length) return;
  const notice = await db.from("contact_chat_messages").insert({ chat_id: chatId, sender: "system", body: HANDOVER_NOTICE, event: "handover" });
  if (notice.error) console.error("Contact chat: handover notice not saved:", notice.error.message);
  await tellAdministrators(db, chatId, visitor.name, visitor.email, visitor.source, firstMessage);
}

/**
 * After a visitor's message while the assistant is still answering: the assistant replies from the saved answers,
 * or the team is brought in when the visitor asks for a person, the assistant cannot answer, it has answered
 * enough times, or it fails.
 */
async function assistantStep(db: Loose, chatId: string, visitor: Visitor, latest: string, wantPerson: boolean) {
  const rows = await readMessages(db, chatId);
  const first = rows.find((row) => row.sender === "visitor")?.body ?? latest;
  if (wantPerson || asksForPerson(latest) || rows.filter((row) => row.sender === "bot").length >= ASSISTANT_ANSWERS_MAX) {
    return handOver(db, chatId, visitor, first);
  }
  const { assistantReply } = await import("./contact-chat-assistant.server");
  const reply = await assistantReply(turnsOf(rows));
  if (!reply) return handOver(db, chatId, visitor, first);
  // The team may have joined or ended the chat while the assistant was thinking; its answer is then dropped.
  const still = await db.from("contact_chats").select("stage, status").eq("id", chatId).maybeSingle();
  const now = still.data as { stage: string; status: string } | null;
  if (!now || now.status !== "open" || now.stage !== "assistant") return;
  const said = await db.from("contact_chat_messages").insert({ chat_id: chatId, sender: "bot", admin_name: ASSISTANT_NAME, body: reply.answer });
  if (said.error) {
    console.error("Contact chat: assistant answer not saved:", said.error.message);
    return handOver(db, chatId, visitor, first);
  }
  if (reply.handover) await handOver(db, chatId, visitor, first);
}

export async function startContactChat(input: { name: string; email: string; message: string; source?: string | undefined }, request: Request): Promise<Answer> {
  const problem = detailsProblem(input.name, input.email) ?? messageProblem(input.message);
  if (problem) return refused(problem);
  const name = cleanName(input.name);
  const email = cleanEmail(input.email);
  const source = input.source === "phone" ? "phone" : "web";
  const db = await admin();

  // A cap on new conversations from one network address or one email, counted from the saved conversations.
  const ipHash = await sha(`contact-chat:${callerAddress(request)}`);
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const [fromAddress, fromEmail] = await Promise.all([
    db.from("contact_chats").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since),
    db.from("contact_chats").select("id", { count: "exact", head: true }).eq("visitor_email", email).gte("created_at", since),
  ]);
  if (fromAddress.error || fromEmail.error) throw fromAddress.error ?? fromEmail.error;
  if ((fromAddress.count ?? 0) >= CHATS_PER_HOUR || (fromEmail.count ?? 0) >= CHATS_PER_HOUR) return refused(BUSY);

  const id = crypto.randomUUID();
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const created = await db.from("contact_chats").insert({ id, visitor_name: name, visitor_email: email, token_hash: await sha(`${id}:${token}`), source, ip_hash: ipHash });
  if (created.error) throw created.error;
  const first = await db.from("contact_chat_messages").insert({ chat_id: id, sender: "visitor", body: cleanMessage(input.message) });
  if (first.error) throw first.error;
  await assistantStep(db, id, { name, email, source }, cleanMessage(input.message), false);
  return conversation(db, { id, token_hash: "", status: "open", stage: "assistant" }, token);
}

export async function sendContactChatMessage(input: { chatId: string; token: string; message: string; wantPerson?: boolean | undefined }): Promise<Answer> {
  const problem = messageProblem(input.message);
  if (problem) return refused(problem);
  const db = await admin();
  const chat = await findChat(db, input.chatId, input.token);
  if (!chat) return refused(NOT_FOUND);
  if (chat.status === "closed") return { ...(await conversation(db, chat, null)), ok: false, message: "This conversation has been closed. Start a new one if you still need help." };

  const recent = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const [lately, all] = await Promise.all([
    db.from("contact_chat_messages").select("id", { count: "exact", head: true }).eq("chat_id", chat.id).eq("sender", "visitor").gte("created_at", recent),
    db.from("contact_chat_messages").select("id", { count: "exact", head: true }).eq("chat_id", chat.id),
  ]);
  if (lately.error || all.error) throw lately.error ?? all.error;
  if ((lately.count ?? 0) >= MESSAGES_PER_TEN_MINUTES) return { ...(await conversation(db, chat, null)), ok: false, message: BUSY };
  if ((all.count ?? 0) >= MESSAGES_PER_CHAT) return { ...(await conversation(db, chat, null)), ok: false, message: "This conversation is full. Please start a new one." };

  const sent = await db.from("contact_chat_messages").insert({ chat_id: chat.id, sender: "visitor", body: cleanMessage(input.message) });
  if (sent.error) throw sent.error;
  if (chat.stage === "assistant") {
    const who = await db.from("contact_chats").select("visitor_name, visitor_email, source").eq("id", chat.id).maybeSingle();
    const visitor = who.data as { visitor_name: string; visitor_email: string; source: string } | null;
    if (visitor) await assistantStep(db, chat.id, { name: visitor.visitor_name, email: visitor.visitor_email, source: visitor.source }, cleanMessage(input.message), input.wantPerson === true);
  }
  return conversation(db, chat, null);
}

export async function readContactChat(input: { chatId: string; token: string }): Promise<Answer> {
  const db = await admin();
  const chat = await findChat(db, input.chatId, input.token);
  return chat ? conversation(db, chat, null) : refused(NOT_FOUND);
}

/**
 * An administrator ends a conversation. The database checks the administrator, writes the ended line the visitor
 * reads and closes the ticket; then the visitor is emailed what the chat was about. The email is keyed on the
 * conversation, so it cannot go twice, and a failed email leaves the chat ended and says so.
 */
export async function closeContactChat(caller: SupabaseClient, input: { chatId: string; reason: CloseReason }): Promise<{ ok: boolean; message: string }> {
  if (!UUID.test(input.chatId)) return { ok: false, message: "That conversation was not found." };
  const closed = await (caller as Loose).rpc("contact_chat_close", { p_chat_id: input.chatId, p_reason: input.reason });
  if (closed.error) throw closed.error;
  const result = closed.data as { ok?: boolean; error?: string; ticket?: string; closed_by?: string } | null;
  if (!result?.ok) return { ok: false, message: result?.error ?? "The chat could not be ended." };

  const db = await admin();
  const [found, rows] = await Promise.all([db.from("contact_chats").select("visitor_name, visitor_email").eq("id", input.chatId).maybeSingle(), readMessages(db, input.chatId)]);
  const visitor = found.data as { visitor_name: string; visitor_email: string } | null;
  if (!visitor) return { ok: true, message: "The chat was ended, but the visitor's email could not be read, so no closing email was sent." };

  const turns = turnsOf(rows);
  const { chatSummary } = await import("./contact-chat-assistant.server");
  const summary = (turns.length ? await chatSummary(turns) : null) ?? fallbackSummary(rows.find((row) => row.sender === "visitor")?.body ?? "");
  const kept = await db.from("contact_chats").update({ summary }).eq("id", input.chatId);
  if (kept.error) console.error("Contact chat: summary not saved:", kept.error.message);

  const ticket = result.ticket ?? ticketNumber(input.chatId);
  const mail = closingEmail({ visitorName: visitor.visitor_name, ticket, closedBy: result.closed_by ?? "our team", reason: input.reason, summary });
  const { trustedInvoke } = await import("./edge-internal.server");
  const sent = await trustedInvoke("send-transactional-email", {
    templateName: "general-notification",
    recipientEmail: visitor.visitor_email,
    idempotencyKey: `contact-chat-closed-${input.chatId}`,
    skipSms: true,
    templateData: { title: mail.title, subject: mail.title, recipientName: visitor.visitor_name, message: mail.message },
  });
  if (!sent.ok || sent.data?.["ok"] === false) {
    console.error("Contact chat: closing email not sent:", JSON.stringify(sent.data ?? {}).slice(0, 200));
    return { ok: true, message: `The chat was ended and ticket ${ticket} is closed, but the closing email to ${visitor.visitor_email} could not be sent.` };
  }
  return { ok: true, message: `The chat was ended, ticket ${ticket} is closed and the closing email was sent to ${visitor.visitor_email}.` };
}
