// Server-only work behind the phone Procurement Review screen, run as the signed-in caller. Simple requests are
// cleared or rejected here; correcting an amount, vendor accounts and meal-plan corrections stay on the website,
// where those steps are handled.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { ProcurementReviewOutput, ReviewDecisionInput, ReviewDecisionOutput } from "./api-schemas/review";
import {
  REVIEW_PENDING_STATUSES,
  comesToProcurement,
  needsReview,
  phoneDecisions,
  providerDescription,
  providerInQueue,
  providerLabel,
  providerTitle,
  reviewDecisionProblem,
  reviewNoticeMessage,
  reviewState,
  reviewStateLabel,
} from "./procurementReviewQueue";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
type Output = z.infer<typeof ProcurementReviewOutput>;
type Queue = Output["queue"][number];

const REVIEW_COLUMNS =
  "source_table, record_id, decision, notes, reviewed_by, reviewed_at, recommended_admin_name, edited_amount, original_amount, return_reason, returned_by, returned_at, return_count";

interface ReviewRow {
  source_table: string;
  record_id: string;
  decision: string | null;
  notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  recommended_admin_name: string | null;
  edited_amount: number | null;
  original_amount: number | null;
  return_reason: string | null;
  returned_by: string | null;
  returned_at: string | null;
  return_count: number | null;
}

const iso = (value: string | null) => {
  if (!value) return null;
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
};
const amount = (value: number | null) => (value === null || value === undefined ? null : Number(value));

const reviewOf = (row: ReviewRow) => ({
  reviewedBy: row.reviewed_by,
  reviewedAt: iso(row.reviewed_at),
  sentTo: row.recommended_admin_name,
  notes: row.notes,
  originalAmount: row.edited_amount === null ? null : amount(row.original_amount),
  correctedAmount: amount(row.edited_amount),
});

/** The caller's staff record, refused unless they review for Procurement or are an administrator. */
export async function requireProcurementReviewer(supabase: Client, userId: string) {
  const employee = await requireActiveStaff(supabase, userId);
  const [reviewer, admin] = await Promise.all([
    supabase.rpc("is_procurement_reviewer", { _user_id: userId }),
    supabase.rpc("is_current_user_admin"),
  ]);
  if (reviewer.error) throw reviewer.error;
  if (admin.error) throw admin.error;
  if (reviewer.data !== true && admin.data !== true) throw apiError(403, "You do not have access to Procurement Review.");
  return employee;
}

export async function procurementReview(supabase: Client): Promise<Output> {
  const [approvals, providers, reviews, decided] = await Promise.all([
    supabase
      .from("approval_requests")
      .select("id, title, type, description, amount, requestedby, requestedby_name, department, status, created_at")
      .in("status", [...REVIEW_PENDING_STATUSES])
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("provider_submission_requests")
      .select(
        "id, request_type, provider_name, phone, amount, description, status, created_at, invoice_number, paper_document_number, requested_payment_method, meal_correction_pending, service_provider_id",
      )
      .in("status", ["pending", "awaiting_finance"])
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("procurement_reviews").select(REVIEW_COLUMNS).limit(5000),
    supabase
      .from("procurement_reviews")
      .select(REVIEW_COLUMNS)
      .not("decision", "in", '("pending","returned")')
      .order("reviewed_at", { ascending: false })
      .limit(50),
  ]);
  if (approvals.error) throw approvals.error;
  if (providers.error) throw providers.error;
  if (reviews.error) throw reviews.error;
  if (decided.error) throw decided.error;

  const saved = new Map<string, ReviewRow>();
  for (const row of (reviews.data ?? []) as ReviewRow[]) saved.set(`${row.source_table}:${row.record_id}`, row);

  const entry = (
    source: string,
    row: {
      id: string;
      title: string;
      kind: string;
      description: string | null;
      amount: number | null;
      requestedBy: string;
      department: string | null;
      status: string;
      created_at: string;
      correction: boolean;
      requestType: string | null;
      vendorId: string | null;
    },
  ): Queue => {
    const key = `${source}:${row.id}`;
    const review = saved.get(key);
    const state = reviewState(review?.decision);
    return {
      key,
      title: row.title,
      kind: row.kind,
      description: row.description,
      amount: amount(row.amount),
      requestedBy: row.requestedBy,
      department: row.department,
      filedAt: iso(row.created_at) ?? new Date(0).toISOString(),
      stage: row.status,
      state: reviewStateLabel(state, row.correction),
      needsAction: needsReview(review?.decision),
      sentBack:
        review && state === "returned"
          ? {
              by: row.correction ? "Automatic checks" : review.returned_by,
              at: iso(review.returned_at),
              reason: review.return_reason,
              times: Number(review.return_count) || 1,
            }
          : null,
      review: review && !needsReview(review.decision) ? reviewOf(review) : null,
      ...phoneDecisions({
        needsAction: needsReview(review?.decision),
        correction: row.correction,
        source,
        requestType: row.requestType,
        vendorId: row.vendorId,
      }),
    };
  };

  const queue: Queue[] = [
    ...(providers.data ?? []).filter(providerInQueue).map((row) =>
      entry("provider_submission_requests", {
        id: row.id,
        title: providerTitle(row),
        kind: providerLabel(row.request_type),
        description: providerDescription(row),
        amount: row.amount,
        requestedBy: row.provider_name || row.phone || "Unknown",
        department: "Procurement",
        status: row.status,
        created_at: row.created_at,
        correction: row.meal_correction_pending === true,
        requestType: row.request_type,
        vendorId: row.service_provider_id,
      }),
    ),
    ...(approvals.data ?? []).filter(comesToProcurement).map((row) =>
      entry("approval_requests", {
        id: row.id,
        title: row.title || "Request",
        kind: row.type || "Request",
        description: row.description,
        amount: row.amount,
        requestedBy: row.requestedby_name || row.requestedby || "Unknown",
        department: row.department,
        status: row.status,
        created_at: row.created_at,
        correction: false,
        requestType: null,
        vendorId: null,
      }),
    ),
  ].sort((a, b) => b.filedAt.localeCompare(a.filedAt));

  // The decided reviews, with what each request is called and where it is now.
  const history = (decided.data ?? []) as ReviewRow[];
  const ids = (source: string) => history.filter((row) => row.source_table === source).map((row) => row.record_id);
  const approvalIds = ids("approval_requests");
  const providerIds = ids("provider_submission_requests");
  const [oldApprovals, oldProviders] = await Promise.all([
    approvalIds.length
      ? supabase
          .from("approval_requests")
          .select("id, title, requestedby, requestedby_name, amount, status")
          .in("id", approvalIds)
      : Promise.resolve({ data: [], error: null }),
    providerIds.length
      ? supabase
          .from("provider_submission_requests")
          .select("id, request_type, provider_name, amount, status, invoice_number, paper_document_number")
          .in("id", providerIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (oldApprovals.error) throw oldApprovals.error;
  if (oldProviders.error) throw oldProviders.error;
  const found = new Map<string, { title: string; requestedBy: string | null; amount: number | null; stage: string }>();
  for (const row of oldApprovals.data ?? [])
    found.set(row.id, {
      title: row.title || "Request",
      requestedBy: row.requestedby_name || row.requestedby,
      amount: amount(row.amount),
      stage: row.status,
    });
  for (const row of oldProviders.data ?? []) {
    const document = row.paper_document_number || row.invoice_number;
    found.set(row.id, {
      title: `${providerLabel(row.request_type)}${document ? ` ${document}` : ""} — ${row.provider_name || "Unnamed"}`,
      requestedBy: row.provider_name,
      amount: amount(row.amount),
      stage: row.status,
    });
  }

  return {
    waiting: queue.filter((row) => row.needsAction).length,
    queue,
    history: history.map((row) => {
      const request = found.get(row.record_id);
      return {
        key: `${row.source_table}:${row.record_id}`,
        title: request?.title ?? "Request (removed)",
        requestedBy: request?.requestedBy ?? null,
        amount: request?.amount ?? amount(row.edited_amount) ?? amount(row.original_amount),
        state: reviewStateLabel(reviewState(row.decision)),
        cleared: row.decision === "approved",
        stage: request?.stage ?? "removed",
        review: reviewOf(row),
      };
    }),
  };
}

type DecisionInput = z.infer<typeof ReviewDecisionInput>;
type DecisionOutput = z.infer<typeof ReviewDecisionOutput>;

/** The request as it is saved now, with what the review record should call it; null when it is gone. */
async function savedRequest(supabase: Client, source: string, id: string) {
  if (source === "approval_requests") {
    const { data, error } = await supabase
      .from("approval_requests")
      .select("id, title, type, amount, requestedby, requestedby_name, status")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      title: data.title || "Request",
      requestedBy: data.requestedby_name || data.requestedby,
      amount: amount(data.amount),
      inQueue: (REVIEW_PENDING_STATUSES as readonly string[]).includes(data.status) && comesToProcurement(data),
      correction: false,
      requestType: null as string | null,
      vendorId: null as string | null,
    };
  }
  const { data, error } = await supabase
    .from("provider_submission_requests")
    .select("id, request_type, provider_name, phone, amount, status, meal_correction_pending, service_provider_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    title: providerTitle(data),
    requestedBy: data.provider_name || data.phone,
    amount: amount(data.amount),
    inQueue: providerInQueue(data),
    correction: data.meal_correction_pending === true,
    requestType: data.request_type as string | null,
    vendorId: data.service_provider_id as string | null,
  };
}

/**
 * Clears or rejects one request as the caller, through the same submit_procurement_review routine as the website,
 * then asks the existing notice service to tell the administrators. What the review record says about the request
 * is read here from the saved request, never taken from the phone. No amount or description is changed.
 */
export async function decideProcurementReview(supabase: Client, input: DecisionInput): Promise<DecisionOutput> {
  const problem = reviewDecisionProblem(input.decision, input.notes);
  if (problem) return { ok: false, message: problem };
  const [source = "", id = ""] = input.key.split(":");

  const [request, existing] = await Promise.all([
    savedRequest(supabase, source, id),
    supabase.from("procurement_reviews").select("decision").eq("source_table", source).eq("record_id", id).maybeSingle(),
  ]);
  if (existing.error) throw existing.error;
  if (!request) throw apiError(404, "That request was not found.");
  if (!request.inQueue) return { ok: false, message: "This request is no longer waiting for Procurement. Refresh the list." };
  const allowed = phoneDecisions({
    needsAction: needsReview(existing.data?.decision),
    correction: request.correction,
    source,
    requestType: request.requestType,
    vendorId: request.vendorId,
  });
  if (!needsReview(existing.data?.decision))
    return { ok: false, message: "This request has already been reviewed and the decision cannot be changed." };
  const withVendor = input.decision === "clear" && allowed.needsVendor && !!input.vendorId;
  if (input.decision === "clear" && allowed.needsVendor && !input.vendorId)
    return { ok: false, message: "Choose a vendor account before clearing this request. Update the app if it does not offer one." };
  if (input.decision === "clear" ? !allowed.canClear && !withVendor : !allowed.canReject)
    return { ok: false, message: allowed.onWebsite ?? "This request has to be decided on the website." };
  if ((request.amount ?? null) !== (input.seenAmount ?? null))
    return { ok: false, message: "The amount on this request has changed. Go back, refresh the list and look at it again." };

  // The vendor account is attached first, through the website's own routine, so the cleared request carries it.
  if (withVendor && input.vendorId) {
    const linked = await supabase.rpc("vendor_account_action", { p_action: "link", p_vendor: input.vendorId, p_request: id });
    if (linked.error || (linked.data as { ok?: boolean } | null)?.ok === false) {
      console.error("Vendor account not attached:", linked.error?.message);
      return { ok: false, message: "That vendor account could not be attached to this request. Choose another, or try again." };
    }
  }

  const decision = input.decision === "clear" ? "approved" : "rejected";
  const notes = (input.notes ?? "").trim();
  const { data, error } = await supabase.rpc("submit_procurement_review", {
    _source_table: source,
    _record_id: id,
    _decision: decision,
    ...(notes ? { _notes: notes } : {}),
    _request_title: request.title,
    ...(request.requestedBy ? { _requested_by: request.requestedBy } : {}),
    _amount: request.amount ?? 0,
  });
  if (error) throw error;
  const answer = data as { ok?: boolean; error?: string } | null;
  if (answer?.ok !== true) return { ok: false, message: answer?.error || "The review could not be saved. Try again." };

  const notice = await supabase.functions.invoke("procurement-review-notify", {
    body: { mode: "reviewed", source_table: source, record_id: id },
  });
  const told = notice.error ? null : ((notice.data ?? null) as { ok?: boolean; error?: string } | null);
  if (told?.ok !== true) console.error("Procurement review notice not confirmed:", notice.error?.message ?? told?.error);
  return { ok: true, message: reviewNoticeMessage(input.decision, told) };
}
