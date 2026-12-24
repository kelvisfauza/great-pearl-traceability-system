// Server-only reads behind the phone Quality screen. Every read runs as the signed-in caller, so the existing
// Quality access rules decide what comes back.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { QualityAssessment, QualityWaiting } from "./api-schemas/quality";
import {
  assessmentPrice,
  assessmentStatusLabel,
  daysWaiting,
  isOverdueWait,
  waitingForQuality,
  type AssessmentLink,
} from "./qualityDesk";
import { requireActiveStaff } from "./staff-home.server";
import { deliverySearchTerm, kampalaDay } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Waiting = z.infer<typeof QualityWaiting>;
type Assessment = z.infer<typeof QualityAssessment>;

/** The caller's staff record, refused unless they have Quality Control access or are an administrator. */
export async function requireQualityStaff(supabase: Client, userId: string, viewOnly = false) {
  const employee = await requireActiveStaff(supabase, userId);
  // A view-only sign-in may read this screen without the department permission; it can save nothing.
  if (viewOnly) return employee;
  const [quality, admin] = await Promise.all([
    supabase.rpc("user_has_permission", { permission_name: "Quality Control" }),
    supabase.rpc("is_current_user_admin"),
  ]);
  if (quality.error) throw quality.error;
  if (admin.error) throw admin.error;
  if (quality.data !== true && admin.data !== true) throw apiError(403, "You do not have access to Quality Control.");
  return employee;
}

const CHUNK = 100;
const chunks = <T>(items: T[]): T[][] =>
  Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, i) => items.slice(i * CHUNK, i * CHUNK + CHUNK));

const capital = (text: string | null) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : "");

/** Supplier names as saved on the supplier's own record, so an old code in a delivery's name field is not shown. */
export async function supplierNames(supabase: Client, ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const names = new Map<string, string>();
  const results = await Promise.all(
    chunks(wanted).map((part) => supabase.from("suppliers").select("id, name").in("id", part)),
  );
  for (const result of results) {
    if (result.error) throw result.error;
    for (const row of result.data ?? []) if (row.name) names.set(row.id, row.name);
  }
  return names;
}

/** Deliveries still waiting for a Quality assessment, by the website's rule. */
export async function qualityWaiting(supabase: Client): Promise<Waiting[]> {
  const today = kampalaDay();
  const records = await supabase
    .from("coffee_records")
    .select("id, date, kilograms, bags, supplier_id, supplier_name, coffee_type, batch_number, status, created_at")
    .in("status", ["pending", "quality_review"])
    .order("created_at", { ascending: false })
    .order("id")
    .limit(1000);
  if (records.error) throw records.error;
  const rows = records.data ?? [];
  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.id);
  const batches = [...new Set(rows.map((row) => row.batch_number).filter((batch): batch is string => Boolean(batch)))];
  const [byRecord, byBatch, names] = await Promise.all([
    Promise.all(
      chunks(ids).map((part) =>
        supabase.from("quality_assessments").select("store_record_id, batch_number").in("store_record_id", part),
      ),
    ),
    Promise.all(
      chunks(batches).map((part) =>
        supabase.from("quality_assessments").select("store_record_id, batch_number").in("batch_number", part),
      ),
    ),
    supplierNames(
      supabase,
      rows.map((row) => row.supplier_id),
    ),
  ]);
  const links: AssessmentLink[] = [];
  for (const result of [...byRecord, ...byBatch]) {
    if (result.error) throw result.error;
    links.push(...(result.data ?? []));
  }

  return waitingForQuality(rows, links).map((row) => {
    const days = daysWaiting(row.date, today);
    return {
      id: row.id,
      date: row.date,
      supplier: (row.supplier_id && names.get(row.supplier_id)) || row.supplier_name || "Supplier not recorded",
      coffeeType: capital(row.coffee_type),
      kilograms: Number(row.kilograms) || 0,
      bags: Number(row.bags) || 0,
      batchNumber: row.batch_number ?? "",
      daysWaiting: days,
      overdue: isOverdueWait(days),
    };
  });
}

const ASSESSMENT_COLUMNS =
  "id, batch_number, store_record_id, moisture, group1_defects, group2_defects, outturn, suggested_price, final_price, admin_discretion_buy, admin_discretion_price, status, assessed_by, system_assessment_by, date_assessed, created_at";
const DELIVERY_COLUMNS = "id, supplier_id, supplier_name, coffee_type, kilograms, batch_number, created_at";
const ASSESSMENT_PAGE = 50;

const reading = (value: number | string | null) => {
  if (value === null || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 10) / 10 : null;
};

/** The newest finished assessments with their delivery; with a search, the newest matching supplier or batch. */
export async function qualityAssessments(supabase: Client, search: string | undefined) {
  const today = kampalaDay();
  const term = deliverySearchTerm(search);

  let list = supabase
    .from("quality_assessments")
    .select(ASSESSMENT_COLUMNS)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(ASSESSMENT_PAGE);
  if (term) {
    // The supplier's name is saved on the delivery, so matching deliveries are found first.
    const matches = await supabase
      .from("coffee_records")
      .select("id")
      .ilike("supplier_name", `%${term}%`)
      .order("created_at", { ascending: false })
      .limit(60);
    if (matches.error) throw matches.error;
    const ids = (matches.data ?? []).map((row) => row.id);
    list = list.or(
      [`batch_number.ilike.%${term}%`, ...(ids.length ? [`store_record_id.in.(${ids.join(",")})`] : [])].join(","),
    );
  }

  const [found, todays] = await Promise.all([
    list,
    supabase.from("quality_assessments").select("id", { count: "exact", head: true }).eq("date_assessed", today),
  ]);
  if (found.error) throw found.error;
  if (todays.error) throw todays.error;
  const rows = found.data ?? [];

  const recordIds = [...new Set(rows.map((row) => row.store_record_id).filter((id): id is string => Boolean(id)))];
  const loose = [...new Set(rows.filter((row) => !row.store_record_id).map((row) => row.batch_number))];
  const [byId, byBatch] = await Promise.all([
    Promise.all(chunks(recordIds).map((part) => supabase.from("coffee_records").select(DELIVERY_COLUMNS).in("id", part))),
    Promise.all(
      chunks(loose).map((part) => supabase.from("coffee_records").select(DELIVERY_COLUMNS).in("batch_number", part)),
    ),
  ]);
  type DeliveryRow = NonNullable<(typeof byId)[number]["data"]>[number];
  const deliveryById = new Map<string, DeliveryRow>();
  const deliveryByBatch = new Map<string, DeliveryRow>();
  for (const result of byId) {
    if (result.error) throw result.error;
    for (const row of result.data ?? []) deliveryById.set(row.id, row);
  }
  for (const result of byBatch) {
    if (result.error) throw result.error;
    for (const row of result.data ?? []) {
      // An assessment saved without its delivery is shown with the batch's newest delivery, as on the website.
      const kept = row.batch_number ? deliveryByBatch.get(row.batch_number) : undefined;
      if (row.batch_number && (!kept || row.created_at > kept.created_at)) deliveryByBatch.set(row.batch_number, row);
    }
  }
  const names = await supplierNames(
    supabase,
    [...deliveryById.values(), ...deliveryByBatch.values()].map((row) => row.supplier_id),
  );

  const assessments: Assessment[] = rows.map((row) => {
    const delivery = (row.store_record_id && deliveryById.get(row.store_record_id)) || deliveryByBatch.get(row.batch_number);
    const assessedOn = (row.date_assessed || row.created_at).slice(0, 10);
    return {
      id: row.id,
      batchNumber: row.batch_number,
      supplier:
        (delivery?.supplier_id && names.get(delivery.supplier_id)) || delivery?.supplier_name || "Supplier not recorded",
      coffeeType: capital(delivery?.coffee_type ?? null),
      kilograms: delivery ? Number(delivery.kilograms) || 0 : null,
      moisture: reading(row.moisture) ?? 0,
      group1: reading(row.group1_defects),
      group2: reading(row.group2_defects),
      outturn: reading(row.outturn),
      pricePerKg: assessmentPrice(row),
      status: assessmentStatusLabel(row.status),
      rejected: (row.status ?? "").toLowerCase() === "rejected",
      assessedBy: row.system_assessment_by || row.assessed_by || "Not recorded",
      assessedOn,
      today: assessedOn === today,
    };
  });
  return { assessments, assessedToday: todays.count ?? 0 };
}
