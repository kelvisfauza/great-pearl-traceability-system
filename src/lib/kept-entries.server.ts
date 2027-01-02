// Which phones still hold entries made with no connection. Each phone reports its own, as the signed-in
// person; only administrators read everyone's. A report says what the phone held when it last reached the
// system, never what it has entered since.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { KeptReportInput, KeptReportsOutput } from "./api-schemas/kept-entries";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
type Line = z.infer<typeof KeptReportInput>["entries"][number];

const iso = (value: string) => new Date(value).toISOString();

export async function reportKept(supabase: Client, userId: string, input: z.infer<typeof KeptReportInput>) {
  const staff = await requireActiveStaff(supabase, userId);
  if (input.waiting + input.needsPerson === 0) {
    const gone = await supabase.from("phone_kept_reports").delete().eq("user_id", userId).eq("device_id", input.deviceId);
    if (gone.error) throw gone.error;
    return { ok: true };
  }
  const oldest = input.entries.map((line) => line.enteredAt).sort()[0] ?? null;
  const saved = await supabase.from("phone_kept_reports").upsert(
    {
      user_id: userId,
      device_id: input.deviceId,
      device_name: input.deviceName || null,
      staff_email: staff.email,
      staff_name: staff.name || null,
      waiting: input.waiting,
      needs_person: input.needsPerson,
      oldest_at: oldest,
      items: input.entries,
      reported_at: new Date().toISOString(),
    },
    { onConflict: "user_id,device_id" },
  );
  if (saved.error) throw saved.error;
  return { ok: true };
}

export async function keptReports(supabase: Client, userId: string): Promise<z.infer<typeof KeptReportsOutput>> {
  await requireActiveStaff(supabase, userId);
  const admin = await supabase.rpc("is_current_user_admin");
  if (admin.error) throw admin.error;
  if (admin.data !== true) throw apiError(403, "Only administrators see what other phones still hold.");
  const { data, error } = await supabase
    .from("phone_kept_reports")
    .select("user_id, device_id, device_name, staff_email, staff_name, waiting, needs_person, oldest_at, items, reported_at")
    .order("oldest_at", { ascending: true, nullsFirst: false })
    .limit(200);
  if (error) throw error;
  return {
    phones: (data ?? [])
      .filter((row) => row.waiting + row.needs_person > 0)
      .map((row) => ({
        id: `${row.user_id}:${row.device_id}`,
        staffName: row.staff_name || row.staff_email,
        deviceName: row.device_name,
        waiting: row.waiting,
        needsPerson: row.needs_person,
        oldestAt: row.oldest_at ? iso(row.oldest_at) : null,
        reportedAt: iso(row.reported_at),
        entries: (Array.isArray(row.items) ? (row.items as unknown as Line[]) : []).slice(0, 30),
      })),
  };
}
