// Server-only read behind the phone Procurement Review screen. It runs as the signed-in caller and is view-only:
// clearing, rejecting and correcting a request stay on the website, where vendor accounts and meal-plan corrections
// are handled.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { ProcurementReviewOutput } from "./api-schemas/review";
import {
  REVIEW_PENDING_STATUSES,
  comesToProcurement,
  needsReview,
  providerDescription,
  providerInQueue,
  providerLabel,
  providerTitle,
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
        "id, request_type, provider_name, phone, amount, description, status, created_at, invoice_number, paper_document_number, requested_payment_method, meal_correction_pending",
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
