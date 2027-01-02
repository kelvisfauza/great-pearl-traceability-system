// Server-only work behind the phone's sampling orders. Reads and writes run as the signed-in caller, so the
// existing sampling-order access rules decide who may create one.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import type {
  NewSamplingOrderInput,
  NewSamplingOrderOutput,
  SamplingOrder,
} from "./api-schemas/sampling";
import { findSimilarSamplingOrders } from "./samplingDuplicates";
import {
  sampleTypeLabel,
  samplingOrderProblem,
  samplingStatusLabel,
  samplingWaiting,
} from "./samplingOrders";
import { exactNamePattern, kampalaDay } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Order = z.infer<typeof SamplingOrder>;
type NewOrder = z.infer<typeof NewSamplingOrderInput>;
type SaveResult = z.infer<typeof NewSamplingOrderOutput>;

const COLUMNS =
  "id, order_number, supplier_name, sample_type, status, delivery_time, created_at, sampled_by, created_by_name, created_by_email, linked_batch_number";

interface Row {
  id: string;
  order_number: string | null;
  supplier_name: string;
  sample_type: string;
  status: string;
  delivery_time: string;
  created_at: string;
  sampled_by: string;
  created_by_name: string | null;
  created_by_email: string;
  linked_batch_number: string | null;
}

function toOrder(row: Row, today: string): Order {
  return {
    id: row.id,
    orderNumber: row.order_number,
    supplier: row.supplier_name,
    sampleType: sampleTypeLabel(row.sample_type),
    status: samplingStatusLabel(row.status),
    waiting: samplingWaiting(row.status),
    today: kampalaDay(new Date(row.created_at)) === today,
    toLabAt: new Date(row.delivery_time).toISOString(),
    createdAt: new Date(row.created_at).toISOString(),
    sampledBy: row.sampled_by,
    createdBy: row.created_by_name || row.created_by_email || null,
    batchNumber: row.linked_batch_number,
  };
}

/** The website's list: the last seven days, plus every order the lab has not finished, newest first. */
async function recentRows(supabase: Client): Promise<Row[]> {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [recent, open] = await Promise.all([
    supabase
      .from("quality_sampling_orders")
      .select(COLUMNS)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("quality_sampling_orders")
      .select(COLUMNS)
      .in("status", ["pending", "received"])
      .order("created_at", { ascending: false })
      .limit(300),
  ]);
  if (recent.error) throw recent.error;
  if (open.error) throw open.error;
  const byId = new Map<string, Row>();
  for (const row of [...(recent.data ?? []), ...(open.data ?? [])])
    byId.set(row.id, row);
  return [...byId.values()].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
}

export async function samplingOrders(supabase: Client): Promise<Order[]> {
  const today = kampalaDay();
  return (await recentRows(supabase)).map((row) => toOrder(row, today));
}

/** Saves a sampling order the way the website's form does; the database gives it its number. */
export async function saveSamplingOrder(
  supabase: Client,
  employee: { name: string | null; email: string },
  input: NewOrder,
): Promise<SaveResult> {
  const refused = (message: string, similar: Order[] = []): SaveResult => ({
    ok: false,
    message,
    similar,
    order: null,
  });
  const today = kampalaDay();
  // An order kept on a phone and sent again after an answer was lost: the first one stands.
  const sentBefore = async (): Promise<SaveResult | null> => {
    if (!input.opId) return null;
    const { data, error } = await supabase.from("quality_sampling_orders").select(COLUMNS).eq("client_op_id", input.opId).limit(1);
    if (error) throw error;
    const row = data?.[0];
    return row ? { ok: true, message: `Sampling order ${row.order_number ?? ""} was already saved.`.replace("  ", " "), similar: [], order: toOrder(row, today) } : null;
  };
  const before = await sentBefore();
  if (before) return before;
  const taken = input.takenAt ? new Date(input.takenAt) : new Date();
  if (taken.getTime() > Date.now() + 5 * 60 * 1000) return refused("The time the sample was taken cannot be in the future.");

  const known = await supabase
    .from("suppliers")
    .select("name")
    .ilike("name", exactNamePattern(input.supplierName))
    .limit(1);
  if (known.error) throw known.error;
  const savedName = known.data?.[0]?.name?.trim();
  const problem = samplingOrderProblem(input, Boolean(savedName));
  if (problem) return refused(problem);

  // The website warns before a second order for the same or a similarly named supplier. It also catches a
  // save sent twice: the first one is in this list.
  if (!input.allowSimilar) {
    const similar = findSimilarSamplingOrders(
      input.supplierName,
      await recentRows(supabase),
    );
    if (similar.length > 0) {
      return refused(
        "This supplier may already have a sampling order. Check these before saving another one.",
        similar.slice(0, 5).map((row) => toOrder(row, today)),
      );
    }
  }

  const { data, error } = await supabase
    .from("quality_sampling_orders")
    .insert({
      moisture_percent: input.moisture ?? null,
      // Written exactly as in the supplier list, so the sample matches its delivery.
      supplier_name: savedName || input.supplierName,
      sample_type: input.sampleType,
      delivery_time: taken.toISOString(),
      sampled_by: input.sampledBy,
      notes: input.notes || null,
      created_by_email: employee.email,
      created_by_name: employee.name || null,
      status: "pending",
      ...(input.opId ? { client_op_id: input.opId } : {}),
    })
    .select(COLUMNS)
    .single();
  if (error) {
    const first = error.code === "23505" ? await sentBefore() : null;
    if (first) return first;
    throw error;
  }
  return {
    ok: true,
    message: `Sampling order ${data.order_number ?? ""} saved.`.replace(
      "  ",
      " ",
    ),
    similar: [],
    order: toOrder(data, today),
  };
}

/**
 * Asks the existing notification service to tell the lab about a new order (and text the pickup staff when
 * the rules call for it). The service checks that the caller created the order and never sends twice.
 */
export async function notifySamplingOrder(supabase: Client, orderId: string) {
  const { data, error } = await supabase.functions.invoke(
    "notify-sampling-order",
    { body: { order: { id: orderId } } },
  );
  const answer = (data ?? null) as { ok?: boolean; error?: string } | null;
  if (error || answer?.ok !== true) {
    console.error(
      "Sampling order notice not sent:",
      error?.message ?? answer?.error,
    );
    return {
      ok: false,
      message:
        "The order is saved, but the lab could not be told. Let them know directly.",
    };
  }
  return {
    ok: true,
    message: "The lab has been told about the new sampling order.",
  };
}
