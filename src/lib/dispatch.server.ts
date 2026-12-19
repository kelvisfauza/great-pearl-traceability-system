// The phone's Dispatch screen: Store's clearance and delivery notes, dispatch monitoring forms and dispatch
// comparison reports, read as the signed-in caller, plus Procurement's confirmation of a clearance through the
// website's own confirm_clearance_procurement routine. Creating, printing and scanning forms stay on the website.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { ClearanceContractsOutput, ConfirmClearanceInput, ConfirmClearanceOutput, DispatchDeskOutput } from "./api-schemas/dispatch";
import { contractIsOpen, contractsForClearance, validateClearanceConfirmation } from "./clearanceWorkflowRules";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
type Row = Record<string, unknown>;
// These tables are newer than the generated types in places, so their rows are read loosely.
type Loose = { from: (table: string) => any; rpc: (fn: string, args?: Record<string, unknown>) => any };
const loose = (supabase: Client) => supabase as unknown as Loose;

const num = (value: unknown) => Number(value) || 0;
const numOrNull = (value: unknown) => (value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const words = (value: unknown, fallback: string) => {
  const s = text(value);
  return s ? s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : fallback;
};

const PERMISSIONS = ["EUDR Documentation", "Store Management", "Procurement", "Quality Control", "Logistics", "Sales Marketing"] as const;

/** Refuses staff who work with none of the dispatch records; says whether the caller may confirm clearances. */
export async function requireDispatchStaff(supabase: Client, userId: string): Promise<{ canConfirm: boolean }> {
  await requireActiveStaff(supabase, userId);
  const [admin, ...rest] = await Promise.all([
    supabase.rpc("is_current_user_admin"),
    ...PERMISSIONS.map((permission_name) => supabase.rpc("user_has_permission", { permission_name })),
  ]);
  for (const answer of [admin, ...rest]) if (answer.error) throw answer.error;
  if (admin.data !== true && !rest.some((answer) => answer.data === true)) throw apiError(403, "You do not have access to Dispatch.");
  // The confirmation routine makes the real decision; this only decides whether the button is offered.
  return { canConfirm: admin.data === true || rest[PERMISSIONS.indexOf("Procurement")]?.data === true };
}

const clearanceState = (row: Row) => {
  const status = String(row["procurement_status"] ?? "");
  if (status === "pending") return "Waiting for Procurement";
  if (status === "confirmed") return row["sale_basis"] === "spot" ? "Confirmed, selling on spot" : row["sale_basis"] === "contract" ? "Confirmed against a contract" : "Confirmed";
  if (status === "legacy") return "Older form";
  return words(status, "Saved");
};

export async function dispatchDesk(supabase: Client, access: { canConfirm: boolean }): Promise<z.infer<typeof DispatchDeskOutput>> {
  const db = loose(supabase);
  const [clearances, monitoring, reports, waiting] = await Promise.all([
    db.from("store_clearance_forms").select("id, form_number, delivery_note_number, clearance_date, destination_buyer, vehicle_registration, driver_name, coffee_type, total_bags, total_weight_kg, procurement_status, sale_basis, sale_id").order("created_at", { ascending: false }).limit(60),
    db.from("dispatch_monitoring_forms").select("id, form_number, dispatch_date, destination_buyer, vehicle_registrations, coffee_type, total_weight_store, buyer_weight, weight_difference, attachment_path, status").order("created_at", { ascending: false }).limit(60),
    db.from("eudr_dispatch_reports").select("id, dispatch_date, destination_buyer, coffee_type, trucks, buyer_verification, total_deducted_weight, created_by_name, status").order("created_at", { ascending: false }).limit(60),
    db.from("store_clearance_forms").select("id", { count: "exact", head: true }).eq("procurement_status", "pending"),
  ]);
  for (const answer of [clearances, monitoring, reports, waiting]) if (answer.error) throw answer.error;
  return {
    canConfirm: access.canConfirm,
    waiting: waiting.count ?? 0,
    clearances: ((clearances.data ?? []) as Row[]).map((row) => ({
      id: String(row["id"]),
      formNumber: String(row["form_number"] ?? ""),
      deliveryNote: text(row["delivery_note_number"]),
      date: String(row["clearance_date"] ?? ""),
      buyer: text(row["destination_buyer"]) ?? "No buyer entered",
      vehicle: text(row["vehicle_registration"]),
      driver: text(row["driver_name"]),
      coffeeType: text(row["coffee_type"]),
      bags: num(row["total_bags"]),
      kilograms: num(row["total_weight_kg"]),
      waiting: row["procurement_status"] === "pending",
      state: clearanceState(row),
      saleAttached: row["sale_id"] !== null && row["sale_id"] !== undefined,
    })),
    monitoring: ((monitoring.data ?? []) as Row[]).map((row) => ({
      id: String(row["id"]),
      formNumber: String(row["form_number"] ?? ""),
      date: String(row["dispatch_date"] ?? ""),
      buyer: text(row["destination_buyer"]),
      vehicles: text(row["vehicle_registrations"]),
      coffeeType: text(row["coffee_type"]),
      storeKilograms: numOrNull(row["total_weight_store"]),
      buyerKilograms: numOrNull(row["buyer_weight"]),
      difference: numOrNull(row["weight_difference"]),
      scanAttached: text(row["attachment_path"]) !== null,
      state: words(row["status"], "Saved"),
    })),
    reports: ((reports.data ?? []) as Row[]).map((row) => {
      const trucks = (Array.isArray(row["trucks"]) ? row["trucks"] : []) as Row[];
      const checks = (Array.isArray(row["buyer_verification"]) ? row["buyer_verification"] : []) as Row[];
      const buyerKg = checks.reduce((sum, check) => sum + num(check["buyer_weight"]), 0);
      return {
        id: String(row["id"]),
        date: String(row["dispatch_date"] ?? ""),
        buyer: text(row["destination_buyer"]) ?? "No buyer entered",
        coffeeType: text(row["coffee_type"]) ?? "Coffee",
        trucks: trucks.length,
        storeKilograms: trucks.reduce((sum, truck) => sum + num(truck["total_weight_store"]), 0),
        // A buyer weight that was never entered is unknown, not zero.
        buyerKilograms: buyerKg > 0 ? buyerKg : null,
        deductedKilograms: num(row["total_deducted_weight"]),
        preparedBy: text(row["created_by_name"]),
        state: words(row["status"], "Saved"),
      };
    }),
  };
}

async function clearance(supabase: Client, id: string) {
  const { data, error } = await loose(supabase).from("store_clearance_forms").select("id, form_number, destination_buyer, total_weight_kg, procurement_status, sale_id").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "Clearance not found");
  return data as Row;
}

async function openContracts(supabase: Client) {
  const open: { id: string; contract_ref: string; buyer_name: string }[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from("buyer_contracts").select("id, contract_ref, buyer_name, status").order("created_at", { ascending: false }).order("id").range(offset, offset + 499);
    if (error) throw error;
    open.push(...(data ?? []).filter((contract) => contractIsOpen(contract.status)));
    if ((data ?? []).length < 500) break;
  }
  return open;
}

/** The clearance about to be confirmed and the buyer contracts it can be confirmed against. */
export async function clearanceContracts(supabase: Client, id: string): Promise<z.infer<typeof ClearanceContractsOutput>> {
  const [form, open] = await Promise.all([clearance(supabase, id), openContracts(supabase)]);
  const offered = contractsForClearance(text(form["destination_buyer"]), open);
  return {
    formNumber: String(form["form_number"] ?? ""),
    buyer: text(form["destination_buyer"]) ?? "No buyer entered",
    kilograms: num(form["total_weight_kg"]),
    waiting: form["procurement_status"] === "pending" && (form["sale_id"] === null || form["sale_id"] === undefined),
    matched: offered.matched,
    contracts: offered.contracts.map((contract) => ({ id: contract.id, reference: contract.contract_ref || "No reference", buyer: contract.buyer_name || "No buyer" })),
  };
}

export async function confirmClearance(supabase: Client, entry: z.infer<typeof ConfirmClearanceInput>): Promise<z.infer<typeof ConfirmClearanceOutput>> {
  const [form, open] = await Promise.all([clearance(supabase, entry.id), openContracts(supabase)]);
  const number = String(form["form_number"] ?? "This clearance");
  if (form["procurement_status"] !== "pending") return { ok: false, message: `${number} is no longer waiting for confirmation. Nothing was changed.` };
  let choice: { basis: string; contractId: string | null };
  try {
    choice = validateClearanceConfirmation(entry.basis, entry.contractId ?? "", String(form["destination_buyer"] ?? ""), open);
  } catch {
    return { ok: false, message: "Choose an available buyer contract. Nothing was changed." };
  }
  const { data, error } = await loose(supabase).rpc("confirm_clearance_procurement", { p_clearance_id: entry.id, p_basis: choice.basis, p_contract_id: choice.contractId });
  if (error) throw error;
  const answer = (data ?? {}) as Row;
  if (answer["ok"] !== true) return { ok: false, message: `${String(answer["error"] ?? "The confirmation was refused")}. Nothing was changed.` };
  const contract = open.find((c) => c.id === choice.contractId);
  return { ok: true, message: choice.basis === "spot" ? `${number} confirmed as selling on spot.` : `${number} confirmed against ${contract?.contract_ref || "the contract"} (${contract?.buyer_name ?? ""}).` };
}
