// Server-only: creating a company announcement from the phone. It saves the same rows the website's Announcement
// form saves, as the signed-in caller, so the saved records' own rules decide who may announce; each saved
// notification then alerts its person's phone through the existing notification trigger.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import type { CreateAnnouncementInput } from "./api-schemas/announcements";
import { ANNOUNCEMENT_DEPARTMENTS, announcementOutcome, announcementProblem } from "./announcements";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
const REPEAT_MS = 2 * 60 * 1000;

/** Administrators and HR, as the announcement records allow. */
export async function canAnnounce(supabase: Client): Promise<boolean> {
  const [admin, hr, hrManager] = await Promise.all([
    supabase.rpc("is_current_user_admin"),
    supabase.rpc("user_has_permission", { permission_name: "Human Resources" }),
    supabase.rpc("user_has_permission", { permission_name: "HR Manager" }),
  ]);
  if (admin.error) throw admin.error;
  return admin.data === true || hr.data === true || hrManager.data === true;
}

export async function announcementDesk(supabase: Client, userId: string) {
  await requireActiveStaff(supabase, userId);
  return { canCreate: await canAnnounce(supabase), departments: [...ANNOUNCEMENT_DEPARTMENTS] };
}

export async function createAnnouncement(supabase: Client, userId: string, entry: z.infer<typeof CreateAnnouncementInput>, now: Date = new Date()) {
  const me = await requireActiveStaff(supabase, userId);
  if (!(await canAnnounce(supabase))) return { ok: false, message: "Only administrators and HR can send announcements." };
  const problem = announcementProblem(entry);
  if (problem) return { ok: false, message: problem };
  const author = me.name || me.email;
  const title = entry.title.trim();
  const message = entry.message.trim();

  // The same announcement sent twice in a row is one announcement.
  const earlier = await supabase.from("announcements").select("id").eq("created_by", author).eq("title", title).gte("created_at", new Date(now.getTime() - REPEAT_MS).toISOString()).limit(1);
  if (earlier.error) throw earlier.error;
  if (earlier.data?.[0]) return { ok: true, message: "This announcement was already sent a moment ago." };

  const saved = await supabase
    .from("announcements")
    .insert({ title, message, priority: entry.priority, target_departments: entry.everyone ? ["All Departments"] : entry.departments, target_roles: [], send_sms: entry.sendSms, created_by: author, status: "draft" })
    .select("id")
    .single();
  if (saved.error) throw saved.error;

  let texts: "sent" | "failed" | "none" = "none";
  if (entry.sendSms) {
    const sent = await supabase.functions.invoke("send-company-announcement", { body: { announcementId: saved.data.id } });
    texts = sent.error ? "failed" : "sent";
    if (sent.error) console.error("Announcement texts not sent:", sent.error.message);
  }

  let people = supabase.from("employees").select("id, department, disabled").eq("status", "Active").limit(2000);
  if (!entry.everyone) people = people.in("department", entry.departments);
  const staff = await people;
  if (staff.error) throw staff.error;
  const rows = (staff.data ?? [])
    .filter((row) => row.disabled !== true)
    .map((row) => ({ type: "announcement", title, message, priority: entry.priority, target_user_id: row.id, target_department: row.department, is_read: false }));
  for (let start = 0; start < rows.length; start += 200) {
    const { error } = await supabase.from("notifications").insert(rows.slice(start, start + 200));
    if (error) {
      console.error("Announcement notifications not saved:", error.message);
      return { ok: true, message: `The announcement was saved, but not everyone's notification could be created (${start} of ${rows.length} done). Check Notifications before sending it again.` };
    }
  }
  return { ok: true, message: announcementOutcome(rows.length, entry.everyone, texts) };
}
