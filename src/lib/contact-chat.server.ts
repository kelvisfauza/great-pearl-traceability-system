// The Contact us chat on the sign-in screens. Nobody is signed in, so every step runs with the server key and a
// visitor reaches only the one conversation whose private key their device holds. Starting a conversation tells
// the administrators inside the system only: it sends no text and no email, so it costs nothing to call.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { ContactChatOutput } from "./api-schemas/contact-chat";
import { CHATS_PER_HOUR, cleanEmail, cleanMessage, cleanName, detailsProblem, firstName, messageProblem, MESSAGES_PER_CHAT, MESSAGES_PER_TEN_MINUTES } from "./contactChat";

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

const refused = (message: string): Answer => ({ ok: false, message, chatId: null, token: null, status: null, messages: [] });
const NOT_FOUND = "This conversation could not be found. Start a new one.";
const BUSY = "You have sent a lot in a short time. Please wait a few minutes and try again.";

function callerAddress(request: Request): string {
  const forwarded = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "";
  return forwarded.split(",")[0]?.trim() || "unknown";
}

interface ChatRow { id: string; token_hash: string; status: string }

async function findChat(db: Loose, chatId: string, token: string): Promise<ChatRow | null> {
  if (!UUID.test(chatId) || token.length < 20) return null;
  const { data, error } = await db.from("contact_chats").select("id, token_hash, status").eq("id", chatId).maybeSingle();
  if (error) throw error;
  const row = data as ChatRow | null;
  return row && row.token_hash === (await sha(`${row.id}:${token}`)) ? row : null;
}

async function conversation(db: Loose, chat: ChatRow, token: string | null): Promise<Answer> {
  const { data, error } = await db.from("contact_chat_messages").select("id, sender, admin_name, body, created_at").eq("chat_id", chat.id).order("created_at", { ascending: true }).limit(MESSAGES_PER_CHAT + 50);
  if (error) throw error;
  const rows = (data ?? []) as { id: string; sender: string; admin_name: string | null; body: string; created_at: string }[];
  return {
    ok: true,
    message: null,
    chatId: chat.id,
    token,
    status: chat.status === "closed" ? "closed" : "open",
    messages: rows.map((row) => ({
      id: row.id,
      from: row.sender === "admin" ? ("team" as const) : ("you" as const),
      name: row.sender === "admin" ? firstName(row.admin_name) : null,
      text: row.body,
      at: new Date(row.created_at).toISOString(),
    })),
  };
}

/** Tells every active administrator, inside the system only, that someone is waiting. A failure never stops the chat. */
async function tellAdministrators(db: Loose, name: string, email: string, source: string) {
  try {
    const { data } = await db.from("employees").select("auth_user_id").in("role", ["Admin", "Administrator", "Super Admin", "Managing Director"]).eq("status", "Active").or("disabled.is.null,disabled.eq.false").not("auth_user_id", "is", null);
    const targets = [...new Set(((data ?? []) as { auth_user_id: string }[]).map((row) => row.auth_user_id))];
    if (!targets.length) return;
    await db.from("notifications").insert(
      targets.map((target) => ({
        title: "New contact chat",
        message: `${name} (${email}) is asking for help from the ${source === "phone" ? "phone app" : "website"} sign-in screen. Open Contact chats in the admin menu to reply.`,
        type: "contact_chat",
        priority: "high",
        target_user_id: target,
      })),
    );
  } catch (error) {
    console.error("Contact chat: administrators were not told:", (error as Error)?.message);
  }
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
  await tellAdministrators(db, name, email, source);
  return conversation(db, { id, token_hash: "", status: "open" }, token);
}

export async function sendContactChatMessage(input: { chatId: string; token: string; message: string }): Promise<Answer> {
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
  return conversation(db, chat, null);
}

export async function readContactChat(input: { chatId: string; token: string }): Promise<Answer> {
  const db = await admin();
  const chat = await findChat(db, input.chatId, input.token);
  return chat ? conversation(db, chat, null) : refused(NOT_FOUND);
}
