// A person's own system notifications for the phone, and the alert a newly saved one sends to their phone.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import type { ClearNoticesOutput, MarkNoticesReadOutput, NoticesOutput } from "./api-schemas/notices";
import { NOTICE_LIST_SIZE, noticeOwners, toNotice } from "./notices";
import { pushToPeople } from "./push.server";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
const COLUMNS = "id, title, message, type, priority, is_read, created_at";

/** The caller's account and staff record ids; refuses an account that cannot use the app. */
async function owners(supabase: Client, userId: string): Promise<string[]> {
  await requireActiveStaff(supabase, userId);
  const { data, error } = await supabase.from("employees").select("id").eq("auth_user_id", userId).maybeSingle();
  if (error) throw error;
  return noticeOwners(userId, data?.id);
}

async function unreadCount(supabase: Client, mine: string[]): Promise<number> {
  const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).in("target_user_id", mine).eq("is_read", false);
  if (error) throw error;
  return count ?? 0;
}

export async function listMyNotices(supabase: Client, userId: string): Promise<z.infer<typeof NoticesOutput>> {
  const mine = await owners(supabase, userId);
  // Named explicitly: an administrator may read everyone's notifications, but this list is the caller's own.
  const [{ data, error }, unread] = await Promise.all([
    supabase.from("notifications").select(COLUMNS).in("target_user_id", mine).order("created_at", { ascending: false }).limit(NOTICE_LIST_SIZE),
    unreadCount(supabase, mine),
  ]);
  if (error) throw error;
  return { unread, notices: (data ?? []).map(toNotice) };
}

export async function markMyNoticesRead(supabase: Client, userId: string, id: string | undefined): Promise<z.infer<typeof MarkNoticesReadOutput>> {
  const mine = await owners(supabase, userId);
  let change = supabase.from("notifications").update({ is_read: true, read_at: new Date().toISOString() }).in("target_user_id", mine).eq("is_read", false);
  if (id) change = change.eq("id", id);
  const { error } = await change;
  if (error) throw error;
  return { ok: true, unread: await unreadCount(supabase, mine) };
}

/** Removes the caller's own notifications for good: one, or all of them. Nobody else's are touched. */
export async function clearMyNotices(supabase: Client, userId: string, id: string | undefined): Promise<z.infer<typeof ClearNoticesOutput>> {
  const mine = await owners(supabase, userId);
  let removal = supabase.from("notifications").delete().in("target_user_id", mine);
  if (id) removal = removal.eq("id", id);
  const { data, error } = await removal.select("id");
  if (error) throw error;
  return { ok: true, removed: data?.length ?? 0, unread: await unreadCount(supabase, mine) };
}

/**
 * Alerts the phone of the person a saved notification is for. Asked by the database the moment one is saved;
 * who is alerted and what it says come from the saved row, never from the request.
 */
export async function pushSavedNotice(id: string): Promise<{ sent: number }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row, error } = await supabaseAdmin.from("notifications").select("id, title, message, target_user_id, is_read").eq("id", id).maybeSingle();
  if (error || !row?.target_user_id || row.is_read === true) return { sent: 0 };
  const { data: staff } = await supabaseAdmin.from("employees").select("auth_user_id").eq("id", row.target_user_id).maybeSingle();
  const person = staff?.auth_user_id ?? row.target_user_id;
  return pushToPeople([person], { kind: "notice", id: row.id, title: row.title ?? "", body: row.message ?? "" });
}

/** Whether a request carries the database's own internal key (the one its triggers and scheduled jobs send). */
export async function fromDatabase(request: Request): Promise<boolean> {
  const secret = request.headers.get("x-internal-secret");
  if (!secret || secret.length <= 20) return false;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("verify_internal_edge_secret", { p_secret: secret });
  return !error && data === true;
}
