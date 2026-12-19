// Server-only work behind the Head of Quality's approvals on the phone. It makes the same saves as the website's
// Quality approvals tab, as the signed-in caller. Approving an assessment makes the database release the lot to
// Finance and move the delivery into stock in the same step, so the phone writes no Finance lot of its own.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { ApprovalDecisionInput, ApprovalDecisionOutput, AssessmentApprovalsOutput } from "./api-schemas/quality";
import { qualityCaller } from "./quality-assessment.server";
import { supplierNames } from "./quality-desk.server";
import {
  AWAITING_APPROVAL_STATUSES,
  awaitingApproval,
  reviewAction,
  reviewActionLabel,
  reviewProblem,
  reviewUpdate,
  submittedPrice,
} from "./qualityApprovalRules";

type Client = SupabaseClient<Database>;
type Approvals = z.infer<typeof AssessmentApprovalsOutput>;
type Decision = z.infer<typeof ApprovalDecisionInput>;
type DecisionResult = z.infer<typeof ApprovalDecisionOutput>;

const NOT_A_HEAD = "Only the Head of Quality can review submitted assessments.";
const REVIEW_COLUMNS =
  "id, batch_number, store_record_id, status, qm_action, qm_reviewed_by, qm_original_price, suggested_price, final_price, quality_note, assessed_by, system_assessment_by, physical_assessment_by, date_assessed, created_at, moisture, group1_defects, group2_defects, below12, pods, husks, stones, fm, outturn, form_number, sampling_order_number, comments, reject_final, analysis_file_id";

const reading = (value: number | string | null) => {
  if (value === null || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 10) / 10 : null;
};
const capital = (text: string | null) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : "");
const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;

/** How many assessments wait for this person's approval; null when they do not approve assessments. */
export async function approvalsWaitingCount(supabase: Client, userId: string): Promise<number | null> {
  const caller = await qualityCaller(supabase, userId);
  if (!caller.head) return null;
  const { count, error } = await supabase
    .from("quality_assessments")
    .select("id", { count: "exact", head: true })
    .in("status", [...AWAITING_APPROVAL_STATUSES])
    .is("qm_action", null);
  if (error) throw error;
  return count ?? 0;
}

/** Assessments waiting for the Head of Quality and the newest reviews, as the website's approvals tab lists them. */
export async function assessmentApprovals(supabase: Client, userId: string): Promise<Approvals> {
  const caller = await qualityCaller(supabase, userId);
  if (!caller.head) return { canApprove: false, waiting: [], reviewed: [] };

  const [pending, log] = await Promise.all([
    supabase
      .from("quality_assessments")
      .select(REVIEW_COLUMNS)
      .in("status", [...AWAITING_APPROVAL_STATUSES])
      .is("qm_action", null)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("quality_manager_approvals")
      .select("id, batch_number, action, reviewer_name, reviewer_email, original_price, approved_price, notes, created_at")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  if (pending.error) throw pending.error;
  if (log.error) throw log.error;
  const rows = pending.data ?? [];

  const recordIds = [...new Set(rows.map((row) => row.store_record_id).filter((id): id is string => Boolean(id)))];
  const deliveries = recordIds.length
    ? await supabase
        .from("coffee_records")
        .select("id, supplier_id, supplier_name, coffee_type, kilograms, bags")
        .in("id", recordIds)
    : { data: [], error: null };
  if (deliveries.error) throw deliveries.error;
  const deliveryById = new Map((deliveries.data ?? []).map((row) => [row.id, row]));
  const names = await supplierNames(
    supabase,
    (deliveries.data ?? []).map((row) => row.supplier_id),
  );

  return {
    canApprove: true,
    waiting: rows.map((row) => {
      const delivery = row.store_record_id ? deliveryById.get(row.store_record_id) : undefined;
      return {
        id: row.id,
        batchNumber: row.batch_number,
        supplier:
          (delivery?.supplier_id && names.get(delivery.supplier_id)) || delivery?.supplier_name || "Supplier not recorded",
        coffeeType: capital(delivery?.coffee_type ?? null),
        kilograms: delivery ? Number(delivery.kilograms) || 0 : null,
        bags: delivery ? Number(delivery.bags) || 0 : null,
        assessedBy: row.system_assessment_by || row.assessed_by || "Not recorded",
        physicallyAssessedBy: row.physical_assessment_by || null,
        assessedOn: (row.date_assessed || row.created_at).slice(0, 10),
        moisture: reading(row.moisture),
        group1: reading(row.group1_defects),
        group2: reading(row.group2_defects),
        below12: reading(row.below12),
        pods: reading(row.pods),
        husks: reading(row.husks),
        stones: reading(row.stones),
        foreignMatter: reading(row.fm),
        outturn: reading(row.outturn),
        submittedPricePerKg: submittedPrice(row),
        formNumber: row.form_number || null,
        samplingOrderNumber: row.sampling_order_number || null,
        comments: row.comments || null,
        note: row.quality_note || null,
        rejectedLot: row.reject_final === true,
        analysisFileAttached: Boolean(row.analysis_file_id),
      };
    }),
    reviewed: (log.data ?? []).map((row) => ({
      id: row.id,
      batchNumber: row.batch_number ?? "",
      action: reviewActionLabel(row.action),
      rejected: row.action === "rejected",
      reviewer: row.reviewer_name || row.reviewer_email || "Not recorded",
      submittedPricePerKg: row.original_price === null ? null : Number(row.original_price),
      approvedPricePerKg: row.approved_price === null ? null : Number(row.approved_price),
      notes: row.notes || null,
      at: new Date(row.created_at).toISOString(),
    })),
  };
}

const refused = (message: string): DecisionResult => ({ ok: false, message });

function errorText(error: unknown): string {
  const message = error && typeof error === "object" ? (error as { message?: unknown }).message : undefined;
  return typeof message === "string" ? message : "";
}

async function assessmentForReview(supabase: Client, id: string) {
  const { data, error } = await supabase.from("quality_assessments").select(REVIEW_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

interface ReviewEntry {
  assessment_id: string;
  batch_number: string;
  action: string;
  reviewer_email: string;
  reviewer_name: string;
  original_price: number;
  approved_price: number | null;
  notes: string | null;
}

/** Writes the review into the approval records unless this assessment already has an entry. False when it failed. */
async function recordReview(supabase: Client, entry: ReviewEntry): Promise<boolean> {
  const existing = await supabase
    .from("quality_manager_approvals")
    .select("id")
    .eq("assessment_id", entry.assessment_id)
    .limit(1);
  if (existing.error) {
    console.error("Approval records not read:", existing.error.message);
    return false;
  }
  if ((existing.data ?? []).length > 0) return true;
  const saved = await supabase.from("quality_manager_approvals").insert(entry);
  if (saved.error) console.error("Approval record not saved:", saved.error.message);
  return !saved.error;
}

/**
 * The Head of Quality's decision on one submitted assessment. Only one review can win: the change is saved only
 * while the assessment is still waiting, and the same person sending the same decision again is answered as done.
 */
export async function decideApproval(supabase: Client, userId: string, input: Decision): Promise<DecisionResult> {
  const caller = await qualityCaller(supabase, userId);
  if (!caller.head) throw apiError(403, NOT_A_HEAD);
  const row = await assessmentForReview(supabase, input.assessmentId);
  if (!row) throw apiError(404, "That assessment was not found.");

  const batch = row.batch_number;
  const submitted = submittedPrice(row);
  const price = input.decision === "approve" ? (input.pricePerKg ?? 0) : 0;
  const action = reviewAction(input.decision, price, submitted);
  const entry: ReviewEntry = {
    assessment_id: row.id,
    batch_number: batch,
    action,
    reviewer_email: caller.email,
    reviewer_name: caller.name,
    original_price: submitted,
    approved_price: action === "rejected" ? null : price,
    notes: input.notes?.trim() || null,
  };
  const unrecorded = " Its entry in the approval records could not be written; tell an administrator.";

  if (!awaitingApproval(row)) {
    // The same person's same decision arriving twice is the earlier save; anything else was reviewed by someone.
    const mine = row.qm_reviewed_by === caller.name && row.qm_action === action;
    const samePrice = action === "rejected" || Math.abs(Number(row.final_price) - price) < 0.0001;
    if (mine && samePrice) {
      const recorded = await recordReview(supabase, entry);
      return { ok: true, message: `The review of batch ${batch} was already saved.${recorded ? "" : unrecorded}` };
    }
    return refused(
      row.qm_action
        ? `Batch ${batch} has already been reviewed by ${row.qm_reviewed_by || "someone else"} (${reviewActionLabel(row.qm_action)}).`
        : `Batch ${batch} is no longer waiting for approval.`,
    );
  }

  const problem = reviewProblem(input.decision, input.pricePerKg, input.notes);
  if (problem) return refused(problem);
  if (Math.abs(input.seenPricePerKg - submitted) >= 0.0001)
    return refused(`The submitted price for batch ${batch} has changed to ${money(submitted)}. Open it again before deciding.`);
  if (input.decision === "approve" && !row.store_record_id)
    return refused(`Batch ${batch} is not linked to a delivery, so it cannot be released to Finance. Review it on the website.`);

  const saved = await supabase
    .from("quality_assessments")
    .update(reviewUpdate(row, action, price, input.notes, caller.name, new Date().toISOString()))
    .eq("id", row.id)
    .in("status", [...AWAITING_APPROVAL_STATUSES])
    .is("qm_action", null)
    .select("id");
  if (saved.error) {
    const text = errorText(saved.error);
    if (text.includes("was not found for approved assessment"))
      return refused(`The delivery for batch ${batch} was not found, so it cannot be released to Finance.`);
    if (text.includes("must have a positive final price")) return refused("Enter the approved price per kilogram.");
    throw saved.error;
  }
  if ((saved.data ?? []).length === 0) {
    const now = await assessmentForReview(supabase, row.id);
    return refused(
      now?.qm_action
        ? `Batch ${batch} has just been reviewed by ${now.qm_reviewed_by || "someone else"} (${reviewActionLabel(now.qm_action)}).`
        : `The review of batch ${batch} was not saved. Your account may not be allowed to change assessments.`,
    );
  }

  let deliveryMoved = true;
  if (action === "rejected" && row.store_record_id) {
    // Rejected lots go to the administrator's rejected-lots list. A caller without Store rights changes nothing.
    const moved = await supabase
      .from("coffee_records")
      .update({ status: "QUALITY_REJECTED" })
      .eq("id", row.store_record_id)
      .select("id");
    if (moved.error) console.error("Delivery status not updated after rejection:", moved.error.message);
    deliveryMoved = !moved.error && (moved.data ?? []).length > 0;
  }
  const recorded = await recordReview(supabase, entry);

  const what =
    action === "rejected"
      ? `Batch ${batch} rejected. It goes to the administrator as a rejected lot.`
      : action === "adjusted"
        ? `Batch ${batch} approved at ${money(price)} per kg, changed from ${money(submitted)}, and released to Finance.`
        : `Batch ${batch} approved at ${money(price)} per kg and released to Finance.`;
  return {
    ok: true,
    message: [
      what,
      deliveryMoved ? "" : "The delivery's status could not be updated; tell an administrator.",
      recorded ? "" : unrecorded.trim(),
    ]
      .filter(Boolean)
      .join(" "),
  };
}
