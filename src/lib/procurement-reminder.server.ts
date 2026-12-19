// A reminder text to a supplier from the phone's Procurement follow-ups. The recipient's number is read from
// the supplier's saved profile, never taken from the phone, and the text goes through the existing text
// service as the caller, so its sender rules, repeat blocking and message checker all apply.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import { reminderOutcome, reminderProblem } from "./procurementReminder";

type Client = SupabaseClient<Database>;

/** Whether the caller is among those the text service lets send staff notices: administrators, HR and Finance. */
export async function canSendReminders(supabase: Client): Promise<boolean> {
  const [privileged, admin] = await Promise.all([
    supabase.rpc("is_admin_hr_or_finance"),
    supabase.rpc("is_current_user_admin"),
  ]);
  if (privileged.error) throw privileged.error;
  if (admin.error) throw admin.error;
  return privileged.data === true || admin.data === true;
}

export async function sendSupplierReminder(
  supabase: Client,
  input: { supplierId: string; message: string },
): Promise<{ ok: boolean; message: string }> {
  const message = input.message.trim();
  const problem = reminderProblem(message);
  if (problem) return { ok: false, message: problem };

  const { data: supplier, error } = await supabase
    .from("suppliers")
    .select("id, name, phone")
    .eq("id", input.supplierId)
    .maybeSingle();
  if (error) throw error;
  if (!supplier) throw apiError(404, "That supplier was not found.");
  const phone = supplier.phone?.trim();
  if (!phone) return { ok: false, message: `${supplier.name} has no phone number on file.` };

  const sent = await supabase.functions.invoke("send-sms", {
    body: { phone, message, userName: supplier.name, messageType: "procurement_reminder" },
  });
  if (sent.error) console.error("Supplier reminder not sent:", sent.error.message);
  return reminderOutcome(sent.error ? null : (sent.data ?? null), supplier.name);
}
