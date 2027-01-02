// The phone's Dispatch screen: Store's clearance and delivery notes, dispatch monitoring forms and dispatch
// comparison reports, read as the signed-in caller, plus Procurement's confirmation of a clearance through the
// website's own confirm_clearance_procurement routine, a new dispatch record and the comparison report filed from it
// (src/lib/dispatchEntry.ts). Creating and printing clearance forms stay on the website.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type {
  ClearanceContractsOutput,
  ConfirmClearanceInput,
  ConfirmClearanceOutput,
  DispatchDeskOutput,
  DispatchRecordInput,
  DispatchReportFormOutput,
  DispatchReportInput,
} from "./api-schemas/dispatch";
import {
  contractIsOpen,
  contractsForClearance,
  validateClearanceConfirmation,
} from "./clearanceWorkflowRules";
import {
  type DispatchFormFacts,
  dispatchRecordProblem,
  dispatchRecordRow,
  dispatchReportProblem,
  dispatchReportRow,
} from "./dispatchEntry";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
type Row = Record<string, unknown>;
// These tables are newer than the generated types in places, so their rows are read loosely.
type Loose = {
  from: (table: string) => any;
  rpc: (fn: string, args?: Record<string, unknown>) => any;
};
const loose = (supabase: Client) => supabase as unknown as Loose;

const num = (value: unknown) => Number(value) || 0;
const numOrNull = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === "" ||
  !Number.isFinite(Number(value))
    ? null
    : Number(value);
const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const words = (value: unknown, fallback: string) => {
  const s = text(value);
  return s
    ? s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())
    : fallback;
};

const PERMISSIONS = [
  "EUDR Documentation",
  "Store Management",
  "Procurement",
  "Quality Control",
  "Logistics",
  "Sales Marketing",
] as const;

/** Refuses staff who work with none of the dispatch records; says whether the caller may confirm clearances. */
export interface DispatchAccess {
  canConfirm: boolean;
  // Store, Logistics and administrators record a dispatch and file its report, as the saved records allow.
  canRecord: boolean;
  name: string;
  email: string;
}

export async function requireDispatchStaff(
  supabase: Client,
  userId: string,
): Promise<DispatchAccess> {
  const me = await requireActiveStaff(supabase, userId);
  const [admin, ...rest] = await Promise.all([
    supabase.rpc("is_current_user_admin"),
    ...PERMISSIONS.map((permission_name) =>
      supabase.rpc("user_has_permission", { permission_name }),
    ),
  ]);
  for (const answer of [admin, ...rest]) if (answer.error) throw answer.error;
  if (admin.data !== true && !rest.some((answer) => answer.data === true))
    throw apiError(403, "You do not have access to Dispatch.");
  // The confirmation routine makes the real decision; this only decides whether the button is offered.
  const has = (permission: (typeof PERMISSIONS)[number]) =>
    rest[PERMISSIONS.indexOf(permission)]?.data === true;
  return {
    canConfirm: admin.data === true || has("Procurement"),
    canRecord:
      admin.data === true || has("Store Management") || has("Logistics"),
    name: me.name,
    email: me.email,
  };
}

const clearanceState = (row: Row) => {
  const status = String(row["procurement_status"] ?? "");
  if (status === "pending") return "Waiting for Procurement";
  if (status === "confirmed")
    return row["sale_basis"] === "spot"
      ? "Confirmed, selling on spot"
      : row["sale_basis"] === "contract"
        ? "Confirmed against a contract"
        : "Confirmed";
  if (status === "legacy") return "Older form";
  return words(status, "Saved");
};

export async function dispatchDesk(
  supabase: Client,
  access: Pick<DispatchAccess, "canConfirm" | "canRecord">,
): Promise<z.infer<typeof DispatchDeskOutput>> {
  const db = loose(supabase);
  const [clearances, monitoring, reports, waiting] = await Promise.all([
    db
      .from("store_clearance_forms")
      .select(
        "id, form_number, delivery_note_number, clearance_date, destination_buyer, vehicle_registration, driver_name, coffee_type, total_bags, total_weight_kg, procurement_status, sale_basis, sale_id, attachments",
      )
      .order("created_at", { ascending: false })
      .limit(60),
    db
      .from("dispatch_monitoring_forms")
      .select(
        "id, form_number, dispatch_date, destination_buyer, vehicle_registrations, coffee_type, total_weight_store, buyer_weight, weight_difference, attachment_path, status",
      )
      .order("created_at", { ascending: false })
      .limit(60),
    db
      .from("eudr_dispatch_reports")
      .select(
        "id, dispatch_date, destination_buyer, coffee_type, trucks, buyer_verification, total_deducted_weight, created_by_name, status, attachment_url",
      )
      .order("created_at", { ascending: false })
      .limit(60),
    db
      .from("store_clearance_forms")
      .select("id", { count: "exact", head: true })
      .eq("procurement_status", "pending"),
  ]);
  for (const answer of [clearances, monitoring, reports, waiting])
    if (answer.error) throw answer.error;
  return {
    canConfirm: access.canConfirm,
    canRecord: access.canRecord,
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
      scans: Array.isArray(row["attachments"]) ? row["attachments"].length : 0,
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
      filed: row["status"] === "filed",
      state: words(row["status"], "Saved"),
    })),
    reports: ((reports.data ?? []) as Row[]).map((row) => {
      const trucks = (
        Array.isArray(row["trucks"]) ? row["trucks"] : []
      ) as Row[];
      const checks = (
        Array.isArray(row["buyer_verification"])
          ? row["buyer_verification"]
          : []
      ) as Row[];
      const buyerKg = checks.reduce(
        (sum, check) => sum + num(check["buyer_weight"]),
        0,
      );
      return {
        id: String(row["id"]),
        date: String(row["dispatch_date"] ?? ""),
        buyer: text(row["destination_buyer"]) ?? "No buyer entered",
        coffeeType: text(row["coffee_type"]) ?? "Coffee",
        trucks: trucks.length,
        storeKilograms: trucks.reduce(
          (sum, truck) => sum + num(truck["total_weight_store"]),
          0,
        ),
        // A buyer weight that was never entered is unknown, not zero.
        buyerKilograms: buyerKg > 0 ? buyerKg : null,
        deductedKilograms: num(row["total_deducted_weight"]),
        preparedBy: text(row["created_by_name"]),
        scanAttached: text(row["attachment_url"]) !== null,
        state: words(row["status"], "Saved"),
      };
    }),
  };
}

async function clearance(supabase: Client, id: string) {
  const { data, error } = await loose(supabase)
    .from("store_clearance_forms")
    .select(
      "id, form_number, destination_buyer, total_weight_kg, procurement_status, sale_id",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "Clearance not found");
  return data as Row;
}

async function openContracts(supabase: Client) {
  const open: { id: string; contract_ref: string; buyer_name: string }[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase
      .from("buyer_contracts")
      .select("id, contract_ref, buyer_name, status")
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + 499);
    if (error) throw error;
    open.push(
      ...(data ?? []).filter((contract) => contractIsOpen(contract.status)),
    );
    if ((data ?? []).length < 500) break;
  }
  return open;
}

/** The clearance about to be confirmed and the buyer contracts it can be confirmed against. */
export async function clearanceContracts(
  supabase: Client,
  id: string,
): Promise<z.infer<typeof ClearanceContractsOutput>> {
  const [form, open] = await Promise.all([
    clearance(supabase, id),
    openContracts(supabase),
  ]);
  const offered = contractsForClearance(text(form["destination_buyer"]), open);
  return {
    formNumber: String(form["form_number"] ?? ""),
    buyer: text(form["destination_buyer"]) ?? "No buyer entered",
    kilograms: num(form["total_weight_kg"]),
    waiting:
      form["procurement_status"] === "pending" &&
      (form["sale_id"] === null || form["sale_id"] === undefined),
    matched: offered.matched,
    contracts: offered.contracts.map((contract) => ({
      id: contract.id,
      reference: contract.contract_ref || "No reference",
      buyer: contract.buyer_name || "No buyer",
    })),
  };
}

export async function confirmClearance(
  supabase: Client,
  entry: z.infer<typeof ConfirmClearanceInput>,
): Promise<z.infer<typeof ConfirmClearanceOutput>> {
  const [form, open] = await Promise.all([
    clearance(supabase, entry.id),
    openContracts(supabase),
  ]);
  const number = String(form["form_number"] ?? "This clearance");
  if (form["procurement_status"] !== "pending")
    return {
      ok: false,
      message: `${number} is no longer waiting for confirmation. Nothing was changed.`,
    };
  let choice: { basis: string; contractId: string | null };
  try {
    choice = validateClearanceConfirmation(
      entry.basis,
      entry.contractId ?? "",
      String(form["destination_buyer"] ?? ""),
      open,
    );
  } catch {
    return {
      ok: false,
      message: "Choose an available buyer contract. Nothing was changed.",
    };
  }
  const { data, error } = await loose(supabase).rpc(
    "confirm_clearance_procurement",
    {
      p_clearance_id: entry.id,
      p_basis: choice.basis,
      p_contract_id: choice.contractId,
    },
  );
  if (error) throw error;
  const answer = (data ?? {}) as Row;
  if (answer["ok"] !== true)
    return {
      ok: false,
      message: `${String(answer["error"] ?? "The confirmation was refused")}. Nothing was changed.`,
    };
  const contract = open.find((c) => c.id === choice.contractId);
  return {
    ok: true,
    message:
      choice.basis === "spot"
        ? `${number} confirmed as selling on spot.`
        : `${number} confirmed against ${contract?.contract_ref || "the contract"} (${contract?.buyer_name ?? ""}).`,
  };
}

type Answer = { ok: boolean; message: string };
const refused = (message: string): Answer => ({ ok: false, message });

/** Saves the website's dispatch record (truck, driver, seals, weights) with the next form number. */
export async function recordDispatch(
  supabase: Client,
  access: DispatchAccess,
  entry: z.infer<typeof DispatchRecordInput>,
  now: Date = new Date(),
): Promise<Answer> {
  if (!access.canRecord)
    return refused(
      "Only Store, Logistics and administrators record a dispatch.",
    );
  const problem = dispatchRecordProblem(entry);
  if (problem) return refused(problem);
  const db = loose(supabase);
  const vehicle = entry.vehicle.trim().toUpperCase();
  // A dispatch kept on a phone and sent again after an answer was lost: the first one stands.
  const sentBefore = async (): Promise<Answer | null> => {
    if (!entry.opId) return null;
    const first = await db.from("dispatch_monitoring_forms").select("form_number").eq("client_op_id", entry.opId).limit(1);
    if (first.error) throw first.error;
    return first.data?.length
      ? { ok: true, message: `This dispatch was already saved as ${String(first.data[0].form_number)}. It was not saved twice.` }
      : null;
  };
  const before = await sentBefore();
  if (before) return before;

  // The same truck saved again by the same person within two minutes is one record.
  const recent = await db
    .from("dispatch_monitoring_forms")
    .select("form_number")
    .eq("created_by", access.email)
    .eq("dispatch_date", entry.date)
    .eq("vehicle_registrations", vehicle)
    .gte("created_at", new Date(now.getTime() - 2 * 60 * 1000).toISOString())
    .limit(1);
  if (recent.error) throw recent.error;
  if (recent.data?.length)
    return {
      ok: true,
      message: `This dispatch was already saved as ${String(recent.data[0].form_number)}. It was not saved twice.`,
    };

  // Two people saving at once can be handed the same number; the second asks again.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const number = await db.rpc("next_dispatch_monitoring_form_number");
    if (number.error) throw number.error;
    const saved = await db
      .from("dispatch_monitoring_forms")
      .insert({ ...dispatchRecordRow(entry, access, String(number.data)), ...(entry.opId ? { client_op_id: entry.opId } : {}) })
      .select("form_number")
      .single();
    if (!saved.error)
      return {
        ok: true,
        message: `Dispatch recorded as ${String(saved.data.form_number)}.`,
      };
    if (saved.error.code !== "23505") throw saved.error;
    const first = await sentBefore();
    if (first) return first;
  }
  return refused(
    "The dispatch could not be numbered just now. Nothing was saved; try again.",
  );
}

const FORM_COLUMNS =
  "id, form_number, dispatch_date, warehouse, coffee_type, destination_buyer, vehicle_registrations, total_weight_store, bags_loaded, batch_references, traceability_confirmed, quality_analysis_attached, attachment_path, attachment_name, status";

async function monitoringForm(supabase: Client, id: string) {
  const { data, error } = await loose(supabase)
    .from("dispatch_monitoring_forms")
    .select(FORM_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "This dispatch record was not found.");
  return data as Row & DispatchFormFacts;
}

/** The dispatch record a comparison report is about to be filed for. */
export async function dispatchReportForm(
  supabase: Client,
  access: DispatchAccess,
  id: string,
): Promise<z.infer<typeof DispatchReportFormOutput>> {
  const form = await monitoringForm(supabase, id);
  return {
    formNumber: form.form_number,
    date: form.dispatch_date ?? "",
    vehicle: text(form.vehicle_registrations),
    location: text(form["warehouse"]) ?? "",
    buyer: text(form["destination_buyer"]) ?? "",
    coffeeType: text(form["coffee_type"]) ?? "",
    supervisor: access.name,
    storeKilograms: num(form.total_weight_store),
    storeBags: num(form.bags_loaded),
    filed: form.status === "filed",
    canFile: access.canRecord,
  };
}

/** Files the comparison report for one dispatch record, once, and marks the record as filed, as the website does. */
export async function fileDispatchReport(
  supabase: Client,
  access: DispatchAccess,
  entry: z.infer<typeof DispatchReportInput>,
): Promise<Answer> {
  if (!access.canRecord)
    return refused(
      "Only Store, Logistics and administrators file a dispatch report.",
    );
  const form = await monitoringForm(supabase, entry.id);
  const problem = dispatchReportProblem(form, entry);
  if (problem) return refused(`${problem} Nothing was saved.`);
  if (entry.storeKilograms !== num(form.total_weight_store))
    return refused(
      "The store weight on this record changed since you opened it. Open it again. Nothing was saved.",
    );
  const db = loose(supabase);

  // Claimed first, only while the record has no report, so two people cannot both file it.
  const claimed = await db
    .from("dispatch_monitoring_forms")
    .update({ status: "filed" })
    .eq("id", entry.id)
    .neq("status", "filed")
    .select("id");
  if (claimed.error) throw claimed.error;
  if (!claimed.data?.length)
    return refused(
      `${form.form_number} already has its dispatch report, or your account cannot change it. Nothing was saved.`,
    );
  const saved = await db
    .from("eudr_dispatch_reports")
    .insert(dispatchReportRow(form, entry, access));
  if (saved.error) {
    // The report was not saved, so the record goes back to where it was.
    await db
      .from("dispatch_monitoring_forms")
      .update({ status: form.status ?? "dispatched" })
      .eq("id", entry.id);
    if (saved.error.code === "42501")
      return refused(
        "Your account cannot file dispatch reports. Nothing was saved.",
      );
    throw saved.error;
  }
  return {
    ok: true,
    message: `Dispatch report filed for ${form.form_number}.`,
  };
}
