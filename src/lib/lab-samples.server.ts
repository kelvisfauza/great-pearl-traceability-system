// Server-only work behind receiving samples in the lab on the phone. It follows the website's Sampling Orders
// tab: the same waiting orders and the same receipt (grams, moisture, who and when), saved as the caller.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { LabSample, ReceiveSampleInput, ReceiveSampleOutput } from "./api-schemas/sampling";
import { sampleReceiptProblem, sampleTypeLabel } from "./samplingOrders";

type Client = SupabaseClient<Database>;
type Sample = z.infer<typeof LabSample>;
type Receipt = z.infer<typeof ReceiveSampleInput>;
type ReceiptResult = z.infer<typeof ReceiveSampleOutput>;

const COLUMNS =
  "id, order_number, supplier_name, sample_type, status, delivery_time, created_at, sampled_by, created_by_name, created_by_email, notes, moisture_percent, received_grams, received_at, received_by, received_observation";

/** How many samples the lab has still to receive. */
export async function samplesToReceiveCount(supabase: Client): Promise<number> {
  const { count, error } = await supabase
    .from("quality_sampling_orders")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (error) throw error;
  return count ?? 0;
}

/** Samples the lab has not finished: those still to receive and those received but not yet assessed. */
export async function labSamples(supabase: Client): Promise<Sample[]> {
  const { data, error } = await supabase
    .from("quality_sampling_orders")
    .select(COLUMNS)
    .in("status", ["pending", "received"])
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    orderNumber: row.order_number,
    supplier: row.supplier_name,
    sampleType: sampleTypeLabel(row.sample_type),
    toReceive: row.status === "pending",
    toLabAt: new Date(row.delivery_time).toISOString(),
    sampledBy: row.sampled_by,
    createdBy: row.created_by_name || row.created_by_email || null,
    notes: row.notes || null,
    moisture: row.moisture_percent === null ? null : Number(row.moisture_percent),
    receivedGrams: row.received_grams === null ? null : Number(row.received_grams),
    receivedAt: row.received_at ? new Date(row.received_at).toISOString() : null,
    receivedBy: row.received_by || null,
    observation: row.received_observation || null,
  }));
}

/**
 * Marks a sample received in the lab, as the website's "Confirm received" does. The receipt is saved only while
 * the order is still pending, so a sample cannot be received twice with different figures.
 */
export async function receiveSample(
  supabase: Client,
  employee: { name: string | null; email: string },
  input: Receipt,
): Promise<ReceiptResult> {
  const problem = sampleReceiptProblem(input.grams, input.moisture);
  if (problem) return { ok: false, message: problem };
  const receiver = employee.name || employee.email;

  const saved = await supabase
    .from("quality_sampling_orders")
    .update({
      status: "received",
      received_grams: input.grams,
      moisture_percent: input.moisture,
      received_at: new Date().toISOString(),
      received_by: receiver,
      received_observation: input.observation?.trim() || null,
    })
    .eq("id", input.orderId)
    .eq("status", "pending")
    .select("order_number");
  if (saved.error) throw saved.error;
  const row = saved.data?.[0];
  if (row) return { ok: true, message: `Sample ${row.order_number ?? ""} received in the lab by ${receiver}.`.replace("  ", " ") };

  const now = await supabase
    .from("quality_sampling_orders")
    .select("order_number, status, received_by, received_grams")
    .eq("id", input.orderId)
    .maybeSingle();
  if (now.error) throw now.error;
  if (!now.data) throw apiError(404, "That sampling order was not found.");
  const number = now.data.order_number ?? "This sample";
  // The same person's same receipt arriving twice is the earlier save.
  if (now.data.status === "received" && now.data.received_by === receiver && Number(now.data.received_grams) === input.grams)
    return { ok: true, message: `${number} was already received in the lab.` };
  return {
    ok: false,
    message:
      now.data.status === "pending"
        ? `${number} could not be marked received. Try again.`
        : `${number} has already been received${now.data.received_by ? ` by ${now.data.received_by}` : ""}.`,
  };
}
