import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { isPromptRef, pickPromptRef, promptState, promptWords, type PromptState } from "./approvalPrompt";
import { approverOf, listPendingApprovals } from "./phone-approvals.server";
import { pushToPeople } from "./push.server";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;

/**
 * The website's approve button: sends the request to the approver's own phone, where the approval is finished.
 * Nothing is decided here. Only a request the phone lists for this person and can approve is sent.
 */
export async function sendApprovalToPhone(supabase: Client, userId: string, input: { refs: string[]; title?: string | undefined }): Promise<{ state: PromptState; message: string }> {
  const staff = await requireActiveStaff(supabase, userId);
  const wanted = input.refs.filter(isPromptRef);
  const list = wanted.length > 0 ? await listPendingApprovals(supabase, await approverOf(supabase, staff)) : { items: [] };
  const ref = pickPromptRef(wanted, list.items);
  if (!ref) return { state: "website", message: "" };
  const item = list.items.find((entry) => entry.ref === ref);
  const title = item?.title ?? input.title ?? null;
  const saved = await supabase.from("phone_approval_prompts" as never).insert({ user_id: userId, ref, title } as never);
  if (saved.error) throw saved.error;
  const phones = await supabase.from("device_tokens").select("token", { count: "exact", head: true }).eq("user_id", userId).eq("app", "expo");
  const state = promptState(ref, phones.count ?? 0);
  if (state === "sent") await pushToPeople([userId], { kind: "approval", ref, title: title ?? "A request" });
  return { state, message: promptWords(state) };
}

/** The phone asks for the approval sent to it. Each one is handed over once, so its screen opens once. */
export async function takeApprovalPrompt(supabase: Client, userId: string): Promise<{ prompt: { ref: string; title: string | null } | null }> {
  await requireActiveStaff(supabase, userId);
  const now = new Date().toISOString();
  const found = await supabase
    .from("phone_approval_prompts" as never)
    .select("id, ref, title")
    .eq("user_id", userId)
    .is("opened_at", null)
    .gt("expires_at", now)
    .order("created_at", { ascending: false })
    .limit(1);
  if (found.error) throw found.error;
  const row = (found.data as unknown as { id: string; ref: string; title: string | null }[] | null)?.[0];
  if (!row) return { prompt: null };
  // Everything waiting is marked, so older ones for the same person do not open one after another.
  const marked = await supabase.from("phone_approval_prompts" as never).update({ opened_at: now } as never).eq("user_id", userId).is("opened_at", null).select("id");
  if (marked.error) throw marked.error;
  if (!(marked.data as unknown as { id: string }[] | null)?.some((entry) => entry.id === row.id)) return { prompt: null };
  return { prompt: { ref: row.ref, title: row.title } };
}
