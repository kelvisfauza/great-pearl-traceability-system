// Server-only work behind entering a Quality assessment on the phone. It makes the same saves as the website's
// Quality Control form, in the same order and as the signed-in caller, so the database's own checks and the
// follow-on steps (Finance lot for a final assessment, sampling order link) stay one rule set.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database, Json } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type {
  AssessmentCheckInput,
  AssessmentCheckOutput,
  AssessmentStartOutput,
  NewAssessmentInput,
  NewAssessmentOutput,
} from "./api-schemas/quality";
import { isRobustaCoffee } from "./assessmentPayload";
import { requireQualityStaff } from "./quality-desk.server";
import {
  ROUTE_STATUSES,
  assessmentEntryProblem,
  assessmentOutcome,
  assessmentRoute,
  canEnterAssessments,
  isQualityHead,
  type AssessmentEntry,
} from "./qualityAssessmentRules";
import { assessmentStatusLabel } from "./qualityDesk";
import { exactNamePattern, kampalaDay } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Start = z.infer<typeof AssessmentStartOutput>;
type CheckInput = z.infer<typeof AssessmentCheckInput>;
type CheckResult = z.infer<typeof AssessmentCheckOutput>;
type SaveInput = z.infer<typeof NewAssessmentInput>;
type SaveResult = z.infer<typeof NewAssessmentOutput>;

const NO_ENTRY = "Your account can view Quality Control but cannot enter assessments.";

/** The caller as Quality staff, with what decides whether they may save and where their assessment goes. */
export async function qualityCaller(supabase: Client, userId: string) {
  const employee = await requireQualityStaff(supabase, userId);
  const { data, error } = await supabase
    .from("employees")
    .select("position, permissions")
    .eq("auth_user_id", userId)
    .maybeSingle();
  if (error) throw error;
  const staff = { role: employee.role, position: data?.position ?? null, permissions: data?.permissions ?? [] };
  return {
    name: employee.name || employee.email || "Quality Controller",
    email: employee.email,
    canEnter: canEnterAssessments(staff),
    head: isQualityHead(staff),
  };
}

const DELIVERY_COLUMNS = "id, date, kilograms, bags, supplier_id, supplier_name, coffee_type, batch_number, status";

async function deliveryById(supabase: Client, id: string) {
  const { data, error } = await supabase.from("coffee_records").select(DELIVERY_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "That delivery was not found.");
  return data;
}

const EXISTING_COLUMNS =
  "id, status, assessment_ref, moisture, group1_defects, group2_defects, system_assessment_by, date_assessed, store_record_id";

/** A saved assessment for this delivery or its batch, newest first; the waiting list hides such deliveries. */
async function existingAssessment(supabase: Client, delivery: { id: string; batch_number: string | null }) {
  const [byRecord, byBatch] = await Promise.all([
    supabase
      .from("quality_assessments")
      .select(EXISTING_COLUMNS)
      .eq("store_record_id", delivery.id)
      .order("created_at", { ascending: false })
      .limit(1),
    delivery.batch_number
      ? supabase
          .from("quality_assessments")
          .select(EXISTING_COLUMNS)
          .eq("batch_number", delivery.batch_number)
          .order("created_at", { ascending: false })
          .limit(1)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (byRecord.error) throw byRecord.error;
  if (byBatch.error) throw byBatch.error;
  return byRecord.data?.[0] ?? byBatch.data?.[0] ?? null;
}

/** Why this delivery cannot be assessed now, or null. */
function deliveryProblem(delivery: { status: string | null; batch_number: string | null }): string | null {
  if (!delivery.batch_number) return "This delivery has no batch number yet. Assess it on the website.";
  if (delivery.status !== "pending" && delivery.status !== "quality_review")
    return "This delivery is no longer waiting for an assessment.";
  return null;
}

const ORDER_COLUMNS =
  "id, order_number, supplier_name, sample_type, sampled_by, delivery_time, received_at, moisture_percent, linked_batch_number";

/** The supplier's newest sampling orders not yet linked to a batch: the same ones the website's form offers. */
async function openSamplingOrders(supabase: Client, supplierName: string) {
  const name = supplierName.trim();
  if (name.length <= 1) return [];
  const { data, error } = await supabase
    .from("quality_sampling_orders")
    .select(ORDER_COLUMNS)
    .ilike("supplier_name", `%${exactNamePattern(name)}%`)
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return (data ?? []).filter((order) => !order.linked_batch_number);
}

async function referencePrice(supabase: Client, robusta: boolean): Promise<number | null> {
  const { data, error } = await supabase
    .from("market_prices")
    .select("arabica_buying_price, robusta_buying_price, robusta_faq_local")
    .eq("price_type", "reference_prices")
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const price = Number(robusta ? data.robusta_buying_price || data.robusta_faq_local : data.arabica_buying_price);
  return Number.isFinite(price) && price > 0 ? price : null;
}

const capital = (text: string | null) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : "");

/** What the assessment form opens with: the delivery, today's reference price and the supplier's open sampling orders. */
export async function assessmentStart(supabase: Client, userId: string, deliveryId: string): Promise<Start> {
  const caller = await qualityCaller(supabase, userId);
  const delivery = await deliveryById(supabase, deliveryId);
  const robusta = isRobustaCoffee(delivery.coffee_type);
  const [existing, price, orders] = await Promise.all([
    existingAssessment(supabase, delivery),
    referencePrice(supabase, robusta),
    openSamplingOrders(supabase, delivery.supplier_name ?? ""),
  ]);
  const reason = !caller.canEnter
    ? NO_ENTRY
    : existing
      ? `This delivery already has an assessment (${assessmentStatusLabel(existing.status)}).`
      : deliveryProblem(delivery);
  return {
    delivery: {
      id: delivery.id,
      date: delivery.date,
      supplier: delivery.supplier_name || "Supplier not recorded",
      coffeeType: capital(delivery.coffee_type),
      robusta,
      kilograms: Number(delivery.kilograms) || 0,
      bags: Number(delivery.bags) || 0,
      batchNumber: delivery.batch_number ?? "",
    },
    canAssess: reason === null,
    reason,
    route: caller.head ? "finance" : "approval",
    referencePrice: price,
    samplingOrders: orders.map((order) => ({
      id: order.id,
      orderNumber: order.order_number ?? "Sampling order",
      sampleType: order.sample_type.replace(/_/g, " "),
      sampledBy: order.sampled_by,
      toLabAt: new Date(order.delivery_time).toISOString(),
      received: Boolean(order.received_at),
      moisture: order.moisture_percent === null ? null : Number(order.moisture_percent),
    })),
  };
}

const entryOf = (input: CheckInput): AssessmentEntry => ({
  referencePrice: input.referencePrice,
  moisture: input.moisture,
  group1: input.group1,
  group2: input.group2,
  below12: input.below12,
  pods: input.pods,
  husks: input.husks,
  stones: input.stones,
  robustaInArabica: input.robustaInArabica,
});

/** Everything a check and a save both need, or the plain reason it cannot go ahead. */
async function prepared(supabase: Client, userId: string, input: CheckInput) {
  const caller = await qualityCaller(supabase, userId);
  if (!caller.canEnter) throw apiError(403, NO_ENTRY);
  const delivery = await deliveryById(supabase, input.deliveryId);
  const [existing, orders] = await Promise.all([
    existingAssessment(supabase, delivery),
    input.samplingOrderId ? openSamplingOrders(supabase, delivery.supplier_name ?? "") : Promise.resolve([]),
  ]);
  const order = input.samplingOrderId ? (orders.find((o) => o.id === input.samplingOrderId) ?? null) : null;
  const entry = entryOf(input);
  const problem = existing
    ? `This delivery already has an assessment (${assessmentStatusLabel(existing.status)}).`
    : (deliveryProblem(delivery) ??
      (input.samplingOrderId && !order
        ? "That sampling order is no longer free for this supplier. Choose again."
        : assessmentEntryProblem(entry, order ? (order.order_number ?? "") : null)));
  const outcome = assessmentOutcome(delivery.coffee_type, entry);
  return { caller, delivery, existing, order, entry, problem, outcome };
}

/** Works out the price and rejection for the typed readings without saving anything. */
export async function checkAssessment(supabase: Client, userId: string, input: CheckInput): Promise<CheckResult> {
  const { caller, delivery, problem, outcome } = await prepared(supabase, userId, input);
  if (problem) return { ok: false, message: problem, result: null };
  return {
    ok: true,
    message: outcome.rejected ? "These readings reject the coffee." : "Price worked out.",
    result: {
      rejected: outcome.rejected,
      reason: outcome.reason,
      pricePerKg: outcome.pricePerKg,
      total: outcome.pricePerKg * (Number(delivery.kilograms) || 0),
      outturn: outcome.outturn,
      foreignMatter: outcome.foreignMatter,
      note: outcome.saved.quality_note,
      route: assessmentRoute(outcome.rejected, caller.head),
    },
  };
}

const refused = (message: string): SaveResult => ({ ok: false, message, reference: null });
const same = (a: number | string | null, b: number) => Math.abs((Number(a) || 0) - b) < 0.0001;

function errorText(error: unknown): string {
  const message = error && typeof error === "object" ? (error as { message?: unknown }).message : undefined;
  return typeof message === "string" ? message : "";
}

/** The delivery's two status steps, in the website's order. A caller without Store rights changes nothing, as there. */
async function advanceDelivery(supabase: Client, deliveryId: string, steps: { deliveryFirst: string; deliveryThen: string }) {
  for (const status of [steps.deliveryFirst, steps.deliveryThen]) {
    const { error } = await supabase
      .from("coffee_records")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", deliveryId);
    if (error) {
      console.error("Delivery status not updated after assessment:", error.message);
      return false;
    }
  }
  return true;
}

/** Saves the assessment exactly as the website's "Save & Send to Finance" does, with the price worked out here. */
export async function saveAssessment(supabase: Client, userId: string, input: SaveInput): Promise<SaveResult> {
  const { caller, delivery, existing, order, entry, problem, outcome } = await prepared(supabase, userId, input);
  const route = assessmentRoute(outcome.rejected, caller.head);
  const statuses = ROUTE_STATUSES[route];
  const today = kampalaDay();
  const batch = delivery.batch_number ?? "";

  if (existing) {
    // The same person sending the same readings again today is the earlier save arriving twice.
    const repeat =
      existing.store_record_id === delivery.id &&
      existing.system_assessment_by === caller.name &&
      existing.date_assessed === today &&
      same(existing.moisture, entry.moisture) &&
      same(existing.group1_defects, entry.group1 ?? 0) &&
      same(existing.group2_defects, entry.group2 ?? 0);
    if (!repeat) return refused(problem ?? "This delivery already has an assessment.");
    await advanceDelivery(supabase, delivery.id, statuses);
    return {
      ok: true,
      message: `The assessment for batch ${batch} was already saved.`,
      reference: existing.assessment_ref ?? null,
    };
  }
  if (problem) return refused(problem);
  if (!same(input.confirmedPricePerKg, outcome.pricePerKg))
    return refused("The price for these readings is different from the one shown. Work out the price again before saving.");

  const assessment: Record<string, Json> = {
    store_record_id: delivery.id,
    batch_number: batch,
    moisture: entry.moisture,
    group1_defects: entry.group1 ?? 0,
    group2_defects: entry.group2 ?? 0,
    below12: entry.below12 ?? 0,
    pods: entry.pods ?? 0,
    husks: entry.husks ?? 0,
    stones: entry.stones ?? 0,
    ...outcome.saved,
    suggested_price: outcome.pricePerKg,
    status: statuses.assessment,
    comments: input.comments || null,
    date_assessed: today,
    assessed_by: caller.name,
    physical_assessment_by: input.physicallyAssessedBy || null,
    system_assessment_by: caller.name,
    form_number: input.formNumber || null,
    sampling_order_id: order?.id ?? null,
    sampling_order_number: order?.order_number ?? null,
  };

  const saved = await supabase.rpc("insert_quality_assessment", { assessment_data: assessment });
  if (saved.error) {
    const text = errorText(saved.error);
    if (text.includes("already exists")) return refused("This delivery already has an assessment.");
    if (text.includes("does not have permission")) throw apiError(403, NO_ENTRY);
    throw saved.error;
  }
  const row = (saved.data ?? null) as { id?: string; assessment_ref?: string | null } | null;
  const reference = row?.assessment_ref ?? null;

  const advanced = await advanceDelivery(supabase, delivery.id, statuses);

  // The website's notices. They never undo a saved assessment, and a failure is only logged, as there.
  const kilograms = Number(delivery.kilograms) || 0;
  const price = outcome.pricePerKg;
  const supplier = delivery.supplier_name || "Unknown";
  try {
    if (!outcome.rejected) {
      const notice = await supabase.from("notifications").insert({
        title: "Quality Assessment Awaiting Approval",
        message: `Batch ${batch} assessed at UGX ${price.toLocaleString("en-US")}/kg and is awaiting approval.`,
        type: "quality",
        recipient_role: caller.head ? "Administrator" : "Quality Manager",
        metadata: { batch_number: batch, supplier, amount: kilograms * price, assessment_id: row?.id ?? null },
      } as never);
      if (notice.error) console.error("Assessment notice not saved:", notice.error.message);
    }
    const teams = await supabase.functions.invoke("teams-notify", {
      body: outcome.rejected
        ? {
            channel: "quality",
            title: `Quality REJECTED - Batch ${batch}`,
            message: `Supplier: ${supplier}\nCoffee: ${delivery.coffee_type}\nKilograms: ${kilograms.toLocaleString("en-US")} kg\nMoisture: ${entry.moisture}%  FM: ${outcome.foreignMatter}%  Outturn: ${outcome.outturn}%\nReason / Comments: ${input.comments || outcome.reason || "-"}\nAssessed by: ${caller.name}`,
          }
        : {
            channel: "quality",
            title: `Quality Assessment - Batch ${batch}`,
            message: `Supplier: ${supplier}\nCoffee: ${delivery.coffee_type}\nKilograms: ${kilograms.toLocaleString("en-US")} kg\nMoisture: ${entry.moisture}%  FM: ${outcome.foreignMatter}%  Outturn: ${outcome.outturn}%\nGroup 1: ${entry.group1 ?? 0}%  Group 2: ${entry.group2 ?? 0}%\nFinal Price: UGX ${price.toLocaleString("en-US")}/kg\nTotal: UGX ${(kilograms * price).toLocaleString("en-US")}\nAssessed by: ${caller.name}`,
          },
    });
    if (teams.error) console.error("Teams notice not sent:", teams.error.message);
  } catch (error) {
    console.error("Assessment notices failed:", errorText(error));
  }

  const what =
    route === "rejected"
      ? `Batch ${batch} saved as rejected.`
      : route === "finance"
        ? `Batch ${batch} approved and released to Finance.`
        : `Batch ${batch} sent to the Head of Quality for approval.`;
  return {
    ok: true,
    message: [
      what,
      reference ? `Write ${reference} on the paper form.` : "",
      advanced ? "" : "The delivery's status could not be updated; tell Store.",
    ]
      .filter(Boolean)
      .join(" "),
    reference,
  };
}
