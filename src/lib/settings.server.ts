// The phone's Settings: the caller's own profile, and for administrators the System Settings controls.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { MyProfile, ProfileUpdateInput, ProfileUpdateOutput, SettingsDeskOutput } from "./api-schemas/settings";
import { profileChanges, profileProblem } from "./myProfile";
import { settingsPath, settingsSections } from "./settingsList";
import { requireActiveStaff } from "./staff-home.server";
import { myPhoto } from "./staff-photos.server";

type Client = SupabaseClient<Database>;
const text = (value: string | null | undefined) => (value && value.trim() ? value.trim() : null);

async function myProfile(supabase: Client, userId: string): Promise<z.infer<typeof MyProfile>> {
  const [{ data, error }, photo] = await Promise.all([
    supabase.from("employees").select("name, email, employee_id, department, position, role, phone, address, emergency_contact").eq("auth_user_id", userId).maybeSingle(),
    myPhoto(supabase, userId),
  ]);
  if (error) throw error;
  if (!data) throw apiError(403, "This account cannot use the app.");
  return {
    name: data.name,
    email: data.email,
    staffNumber: text(data.employee_id),
    department: text(data.department),
    position: text(data.position),
    role: data.role,
    phone: text(data.phone),
    address: text(data.address),
    emergencyContact: text(data.emergency_contact),
    photo,
  };
}

export async function settingsDesk(supabase: Client, userId: string, site: string): Promise<z.infer<typeof SettingsDeskOutput>> {
  await requireActiveStaff(supabase, userId);
  // The website opens System Settings to Administrators and the Super Admin only.
  const [profile, admin] = await Promise.all([myProfile(supabase, userId), supabase.rpc("is_current_user_administrator")]);
  if (admin.error) throw admin.error;
  return {
    profile,
    systemSettings:
      admin.data === true
        ? settingsSections().map((section) => ({
            title: section.title,
            items: section.items.map((entry) => ({ key: entry.path ?? `tool:${entry.id}`, title: entry.title, keywords: entry.keywords, url: `${site}${settingsPath(entry)}` })),
          }))
        : null,
  };
}

/** Saves the caller's own phone, address and emergency contact through the website's own-profile routine. */
export async function updateMyProfile(supabase: Client, userId: string, edit: z.infer<typeof ProfileUpdateInput>): Promise<z.infer<typeof ProfileUpdateOutput>> {
  await requireActiveStaff(supabase, userId);
  const problem = profileProblem(edit);
  if (problem) return { ok: false, message: problem, profile: await myProfile(supabase, userId) };
  const changes = profileChanges(edit);
  const { data, error } = await supabase.rpc("update_own_employee_profile", {
    ...(changes.phone ? { _phone: changes.phone } : {}),
    ...(changes.address ? { _address: changes.address } : {}),
    ...(changes.emergencyContact ? { _emergency_contact: changes.emergencyContact } : {}),
  });
  if (error) throw error;
  const saved = (data as { success?: unknown } | null)?.success === true;
  return { ok: saved, message: saved ? "Your profile was saved." : "Your profile could not be saved. Nothing was changed.", profile: await myProfile(supabase, userId) };
}
