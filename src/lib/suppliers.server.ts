// The phone's Suppliers screen. Reads and the edit run as the signed-in caller, so the saved records' own rules
// decide who sees suppliers (Procurement, Quality, Store and administrators) and who may edit them (administrators).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { SupplierListOutput, SupplierOutput, SupplierUpdateInput, SupplierUpdateOutput } from "./api-schemas/suppliers";
import { requireActiveStaff } from "./staff-home.server";
import { deliverySearchTerm } from "./storeDeliveries";

type Client = SupabaseClient<Database>;

/** Refuses staff the supplier records refuse, instead of showing them an empty list. */
export async function requireSupplierAccess(supabase: Client, userId: string): Promise<number> {
  await requireActiveStaff(supabase, userId);
  const { count, error } = await supabase.from("suppliers").select("id", { count: "exact", head: true });
  if (error) throw error;
  if (!count) throw apiError(403, "You do not have access to Suppliers.");
  return count;
}

export async function supplierList(supabase: Client, total: number, search: string | undefined): Promise<z.infer<typeof SupplierListOutput>> {
  const term = deliverySearchTerm(search);
  let list = supabase.from("suppliers").select("id, name, code, phone, origin").order("name", { ascending: true }).limit(100);
  if (term) list = list.or(`name.ilike.%${term}%,code.ilike.%${term}%,phone.ilike.%${term}%`);
  const { data, error } = await list;
  if (error) throw error;
  return { total, suppliers: (data ?? []).map((row) => ({ id: row.id, name: row.name, code: row.code, phone: row.phone || null, origin: row.origin || null })) };
}

async function isAdmin(supabase: Client): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_current_user_admin");
  if (error) throw error;
  return data === true;
}

export async function supplierProfile(supabase: Client, id: string): Promise<z.infer<typeof SupplierOutput>> {
  const [found, admin, latest] = await Promise.all([
    supabase.from("suppliers").select("id, name, code, phone, alternative_phone, email, origin, date_registered, bank_name, account_name, account_number").eq("id", id).maybeSingle(),
    isAdmin(supabase),
    supabase.from("coffee_records").select("id, date, kilograms, bags, coffee_type, batch_number, status", { count: "exact" }).eq("supplier_id", id).order("date", { ascending: false }).limit(50),
  ]);
  if (found.error) throw found.error;
  if (latest.error) throw latest.error;
  if (!found.data) throw apiError(404, "Supplier not found");
  // Every saved delivery counts toward the total, not only the newest page.
  let totalKilograms = 0;
  for (let from = 0; ; from += 1000) {
    const page = await supabase.from("coffee_records").select("kilograms").eq("supplier_id", id).order("id", { ascending: true }).range(from, from + 999);
    if (page.error) throw page.error;
    for (const row of page.data ?? []) totalKilograms += Number(row.kilograms) || 0;
    if ((page.data ?? []).length < 1000) break;
  }
  const s = found.data;
  const deliveries = latest.data ?? [];
  return {
    id: s.id,
    name: s.name,
    code: s.code,
    phone: s.phone || null,
    alternativePhone: s.alternative_phone || null,
    email: s.email || null,
    origin: s.origin || null,
    registered: s.date_registered || null,
    canEdit: admin,
    bank: admin ? { bankName: s.bank_name || null, accountName: s.account_name || null, accountNumber: s.account_number || null } : null,
    deliveryCount: latest.count ?? deliveries.length,
    totalKilograms,
    lastDelivery: deliveries[0]?.date ?? null,
    deliveries: deliveries.map((row) => ({
      id: row.id,
      date: row.date,
      kilograms: Number(row.kilograms) || 0,
      bags: Number(row.bags) || 0,
      coffeeType: row.coffee_type,
      batch: row.batch_number || null,
      status: row.status,
    })),
  };
}

/** An administrator's edit of a supplier's details, with the website's notice to the supplier. Deliveries stay linked by id. */
export async function updateSupplier(supabase: Client, entry: z.infer<typeof SupplierUpdateInput>, now: Date = new Date()): Promise<z.infer<typeof SupplierUpdateOutput>> {
  if (!(await isAdmin(supabase))) throw apiError(403, "Only administrators can edit supplier information.");
  const { data, error } = await supabase
    .from("suppliers")
    .update({
      name: entry.name,
      phone: entry.phone || null,
      origin: entry.origin,
      bank_name: entry.bankName || null,
      account_name: entry.accountName || null,
      account_number: entry.accountNumber || null,
      email: entry.email || null,
      alternative_phone: entry.alternativePhone || null,
      updated_at: now.toISOString(),
    })
    .eq("id", entry.id)
    .select("id, code");
  if (error) throw error;
  const saved = data?.[0];
  if (!saved) throw apiError(404, "Supplier not found");

  // The website's notices to the supplier, sent as the caller. A failed notice never undoes the saved change.
  const told: string[] = [];
  if (entry.email) {
    const mail = await supabase.functions
      .invoke("send-transactional-email", {
        body: {
          templateName: "supplier-update-notice",
          recipientEmail: entry.email,
          idempotencyKey: `supplier-update-${entry.id}-${now.getTime()}`,
          templateData: {
            supplierName: entry.name,
            supplierCode: saved.code || "",
            phone: entry.phone || "",
            alternativePhone: entry.alternativePhone || "",
            email: entry.email,
            origin: entry.origin,
            bankName: entry.bankName || "",
            accountName: entry.accountName || "",
            accountNumber: entry.accountNumber || "",
            updatedBy: "Procurement",
            updatedAt: now.toLocaleDateString("en-UG", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Kampala" }),
          },
        },
      })
      .catch((failure: unknown) => ({ error: { message: String(failure) }, data: null }));
    if (mail.error) console.error("Supplier update email not sent:", mail.error.message);
    else told.push("email");
  }
  const phone = entry.phone || entry.alternativePhone;
  if (phone) {
    const sms = await supabase.functions
      .invoke("send-sms", {
        body: {
          phone,
          message: `Dear ${entry.name}, your profile at Great Agro Coffee has been updated. Check your email for details or contact procurement.`,
          userName: entry.name,
          messageType: "supplier_update",
        },
      })
      .catch((failure: unknown) => ({ error: { message: String(failure) }, data: null }));
    const answer = sms.data as { ok?: unknown; success?: unknown } | null;
    if (sms.error || answer?.ok === false || answer?.success === false) console.error("Supplier update text not sent:", sms.error?.message ?? "refused");
    else told.push("text");
  }
  return { ok: true, message: told.length ? `Saved. ${entry.name} was told by ${told.join(" and ")}.` : `Saved. No notice reached ${entry.name}.` };
}
