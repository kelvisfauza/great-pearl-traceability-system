// Server-only work behind the phone Store screen. Every read and write runs as the signed-in caller, so the
// existing Store access rules and the delivery checks in the database decide what is saved.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type {
  NewDeliveryInput,
  NewDeliveryOutput,
  StoreDelivery,
} from "./api-schemas/store";
import { requireActiveStaff } from "./staff-home.server";
import {
  batchBelongsToDay,
  deliveryDayProblem,
  deliverySearchTerm,
  deliveryStage,
  exactNamePattern,
  kampalaDay,
} from "./storeDeliveries";
import {
  availableDeliveryOrders,
  validateDeliverySample,
} from "./storeDeliveryRules";

type Client = SupabaseClient<Database>;
type Delivery = z.infer<typeof StoreDelivery>;
type NewDelivery = z.infer<typeof NewDeliveryInput>;
type SaveResult = z.infer<typeof NewDeliveryOutput>;

export const DELIVERY_COLUMNS =
  "id, date, supplier_name, coffee_type, kilograms, bags, batch_number, status, sample_taken, created_at";

interface DeliveryRow {
  id: string;
  date: string;
  supplier_name: string | null;
  coffee_type: string | null;
  kilograms: number | string | null;
  bags: number | string | null;
  batch_number: string | null;
  status: string | null;
  sample_taken: boolean | null;
  created_at: string;
}

export function toDelivery(row: DeliveryRow): Delivery {
  return {
    id: row.id,
    date: row.date,
    supplier: row.supplier_name || "Supplier not recorded",
    // Saved as "arabica" by some screens and "Arabica" by others; shown one way.
    coffeeType: row.coffee_type
      ? row.coffee_type.charAt(0).toUpperCase() + row.coffee_type.slice(1)
      : "",
    kilograms: Number(row.kilograms) || 0,
    bags: Number(row.bags) || 0,
    batchNumber: row.batch_number || null,
    stage: deliveryStage(row.status),
    sampleTaken: row.sample_taken ?? null,
    recordedAt: new Date(row.created_at).toISOString(),
  };
}

/** The caller's staff record, refused unless they have Store access or are an administrator. */
export async function requireStoreStaff(supabase: Client, userId: string, viewOnly = false) {
  const employee = await requireActiveStaff(supabase, userId);
  // A view-only sign-in may read this screen without the department permission; it can save nothing.
  if (viewOnly) return employee;
  const [store, admin] = await Promise.all([
    supabase.rpc("user_has_permission", {
      permission_name: "Store Management",
    }),
    supabase.rpc("is_current_user_admin"),
  ]);
  if (store.error) throw store.error;
  if (admin.error) throw admin.error;
  if (store.data !== true && admin.data !== true)
    throw apiError(403, "You do not have access to Store.");
  return employee;
}

const SUPPLIER_PAGE = 8;

/** Suppliers to pick from: by name when searching, otherwise those who delivered most recently. */
export async function storeSuppliers(
  supabase: Client,
  search: string | undefined,
) {
  const term = deliverySearchTerm(search);
  if (term) {
    const { data, error } = await supabase
      .from("suppliers")
      .select("id, name, phone")
      .ilike("name", `%${term}%`)
      .order("name")
      .limit(SUPPLIER_PAGE);
    if (error) throw error;
    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      phone: row.phone || null,
    }));
  }
  const recent = await supabase
    .from("coffee_records")
    .select("supplier_id")
    .not("supplier_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(60);
  if (recent.error) throw recent.error;
  const ids: string[] = [];
  for (const row of recent.data ?? []) {
    if (row.supplier_id && !ids.includes(row.supplier_id))
      ids.push(row.supplier_id);
    if (ids.length === SUPPLIER_PAGE) break;
  }
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from("suppliers")
    .select("id, name, phone")
    .in("id", ids);
  if (error) throw error;
  const byId = new Map((data ?? []).map((row) => [row.id, row]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row
      ? [{ id: row.id, name: row.name, phone: row.phone || null }]
      : [];
  });
}

/** Sets aside the next batch number for that day, through the same routine the website uses. */
export async function reserveDeliveryBatch(supabase: Client, date: string) {
  const problem = deliveryDayProblem(date, kampalaDay());
  if (problem) throw apiError(422, problem);
  // The routine is not in the generated types yet.
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    fn: "next_batch_number",
    args: { p_date: string },
  ) => PromiseLike<{ data: unknown; error: unknown }>;
  const { data, error } = await rpc("next_batch_number", { p_date: date });
  if (error) throw error;
  if (typeof data !== "string" || !batchBelongsToDay(data, date))
    throw new Error("next_batch_number gave no batch number");
  return { date, batchNumber: data };
}

const ORDER_COLUMNS =
  "id,supplier_name,order_number,delivery_time,sample_type,linked_store_record_id,linked_batch_number";

async function supplierById(supabase: Client, supplierId: string) {
  const { data, error } = await supabase
    .from("suppliers")
    .select("id, name")
    .eq("id", supplierId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** That supplier's sampling orders not yet attached to a delivery, newest first. */
export async function deliverySamplingOrders(
  supabase: Client,
  supplierId: string,
) {
  const supplier = await supplierById(supabase, supplierId);
  if (!supplier) throw apiError(404, "That supplier was not found.");
  const { data, error } = await supabase
    .from("quality_sampling_orders")
    .select(ORDER_COLUMNS)
    .ilike("supplier_name", exactNamePattern(supplier.name))
    .is("linked_store_record_id", null)
    .is("linked_batch_number", null)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(100);
  if (error) throw error;
  return availableDeliveryOrders(data ?? [], supplier.name).map((order) => ({
    id: order.id,
    orderNumber: order.order_number,
    deliveryTime: new Date(order.delivery_time).toISOString(),
    sampleType: order.sample_type.replace(/_/g, " "),
  }));
}

const refused = (message: string, newBatchNeeded = false): SaveResult => ({
  ok: false,
  message,
  newBatchNeeded,
  delivery: null,
});

function errorCode(error: unknown): string {
  const code =
    error && typeof error === "object"
      ? (error as { code?: unknown }).code
      : undefined;
  return typeof code === "string" ? code : "";
}

/**
 * Saves a delivery the way the website's Store form does: same checks, same record, waiting for Quality.
 * The website's Finance lot and department notices are not written here; for Store staff the access rules
 * already refuse both on the website, and the lot is made when Quality assesses the delivery.
 */
export async function saveStoreDelivery(
  supabase: Client,
  employee: { name: string | null; email: string },
  input: NewDelivery,
): Promise<SaveResult> {
  const saved = async (): Promise<SaveResult | null> => {
    const { data, error } = await supabase
      .from("coffee_records")
      .select(DELIVERY_COLUMNS)
      .eq("client_op_id", input.opId)
      .maybeSingle();
    if (error) throw error;
    return data
      ? {
          ok: true,
          message: "Delivery saved.",
          newBatchNeeded: false,
          delivery: toDelivery(data),
        }
      : null;
  };

  // A repeated send of the same filled form answers with the delivery already saved.
  const already = await saved();
  if (already) return already;

  const dayProblem = deliveryDayProblem(input.date, kampalaDay());
  if (dayProblem) return refused(dayProblem);
  if (!batchBelongsToDay(input.batchNumber, input.date)) {
    return refused(
      "The batch number does not belong to that delivery day.",
      true,
    );
  }

  const supplier = await supplierById(supabase, input.supplierId);
  if (!supplier) return refused("Choose the supplier from the list.");

  let sampling: { sample_taken: boolean; sampling_order_id: string | null };
  try {
    if (input.sampleTaken) {
      const orders = input.samplingOrderId
        ? await supabase
            .from("quality_sampling_orders")
            .select(ORDER_COLUMNS)
            .eq("id", input.samplingOrderId)
        : { data: [], error: null };
      if (orders.error) throw orders.error;
      sampling = validateDeliverySample(
        "yes",
        input.samplingOrderId ?? "",
        supplier.name,
        orders.data ?? [],
      );
    } else {
      sampling = validateDeliverySample("no", "", supplier.name, []);
    }
  } catch (error) {
    if (errorCode(error)) throw error;
    return refused("Attach an available sampling order for this supplier.");
  }

  const [batchUsed, sameEntry] = await Promise.all([
    supabase
      .from("coffee_records")
      .select("id")
      .eq("batch_number", input.batchNumber)
      .limit(1),
    supabase
      .from("coffee_records")
      .select("id")
      .eq("supplier_name", supplier.name)
      .eq("kilograms", input.kilograms)
      .eq("date", input.date)
      .limit(1),
  ]);
  if (batchUsed.error) throw batchUsed.error;
  if (sameEntry.error) throw sameEntry.error;
  if ((batchUsed.data ?? []).length > 0) {
    return refused(
      `Batch number ${input.batchNumber} was used by another delivery.`,
      true,
    );
  }
  if ((sameEntry.data ?? []).length > 0) {
    return refused(
      `A delivery of ${input.kilograms} kg from ${supplier.name} on that day is already recorded.`,
    );
  }

  const { data, error } = await supabase
    .from("coffee_records")
    .insert({
      id: crypto.randomUUID(),
      supplier_name: supplier.name,
      supplier_id: supplier.id,
      coffee_type: input.coffeeType,
      bags: input.bags,
      kilograms: input.kilograms,
      date: input.date,
      batch_number: input.batchNumber,
      status: "pending",
      created_by: employee.name || employee.email || "Store Department",
      sample_taken: sampling.sample_taken,
      sampling_order_id: sampling.sampling_order_id,
      client_op_id: input.opId,
    })
    .select(DELIVERY_COLUMNS)
    .single();
  if (error) {
    const code = errorCode(error);
    // Two sends of the same form raced: the first one saved it.
    if (code === "23505") {
      const first = await saved();
      if (first) return first;
    }
    // The database's own delivery checks (a repeat within three days, a sampling order already attached)
    // explain themselves in plain words.
    if (code === "P0001") return refused(error.message);
    throw error;
  }
  return {
    ok: true,
    message: `Delivery saved as batch ${input.batchNumber}.`,
    newBatchNeeded: false,
    delivery: toDelivery(data),
  };
}
