// Server-only: the requests the phone's Approvals list was missing. Provider and meal-plan requests (Admin, then
// Finance), administrators' wallet operations waiting for Finance, and paying any of them in parts. Every decision
// and payment is made by the website's own services (process-provider-submission, admin-wallet-operation,
// finance-partial-payment), asked once as the signed-in caller, so their checks stay the single rule set. An answer
// that never arrives is reported as unknown, never as a failure, so nobody pays twice.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import type { ApprovalItem, PartPaymentInput } from "./api-schemas/approvals";
import {
  partMethods,
  partPayProblem,
  payPhone,
  readPartPayAnswer,
  readReleaseAnswer,
  type Approver,
  type PartMethod,
  type PartSource,
  type PayProvider,
} from "./phoneApprovals";
import { needsReview, providerDescription, providerLabel, providerTitle } from "./procurementReviewQueue";
import { readWalletOpAnswer } from "./walletOps";

type Client = SupabaseClient<Database>;
type Item = z.input<typeof ApprovalItem>;
type Row = Record<string, unknown>;

const num = (value: unknown) => Math.round(Number(value) || 0);
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const iso = (value: unknown) => {
  const time = typeof value === "string" ? new Date(value) : null;
  return time && !Number.isNaN(time.getTime()) ? time.toISOString() : null;
};
const refused = (message: string) => ({ ok: false, message });
const ugx = (amount: number) => `UGX ${amount.toLocaleString("en-US")}`;

/**
 * Asks one of the website's payment services as the caller. `refused` means the service said this person may not
 * use it (they simply have nothing to see there); `none` means no answer came, which is never read as a result.
 */
async function ask(supabase: Client, service: string, body: Row): Promise<{ kind: "answer"; data: Row } | { kind: "refused" } | { kind: "none" }> {
  try {
    const { data, error } = await supabase.functions.invoke(service, { body });
    if (error) {
      const status = (error as { context?: { status?: number } }).context?.status;
      if (status === 401 || status === 403) return { kind: "refused" };
      console.error(`${service} gave no answer:`, error.message);
      return { kind: "none" };
    }
    return data && typeof data === "object" ? { kind: "answer", data: data as Row } : { kind: "none" };
  } catch (error) {
    console.error(`${service} failed to answer:`, error);
    return { kind: "none" };
  }
}

/** What has been paid so far against each source, as the part-payment service has it. */
export async function partsPaid(supabase: Client, source: PartSource, ids: string[]): Promise<Map<string, { total: number; paid: number; closed: boolean }>> {
  const found = new Map<string, { total: number; paid: number; closed: boolean }>();
  if (!ids.length) return found;
  const reply = await ask(supabase, "finance-partial-payment", { action: "get", sourceType: source, sourceIds: ids });
  if (reply.kind === "none") throw new Error("Part payments could not be read");
  const rows = reply.kind === "answer" && reply.data["ok"] === true ? ((reply.data["payments"] ?? []) as Row[]) : [];
  for (const row of rows) found.set(String(row["source_id"]), { total: num(row["total_amount"]), paid: num(row["paid_amount"]), closed: row["status"] === "balance_rejected" || row["status"] === "fully_paid" });
  return found;
}

const PAY_OF: Record<PartMethod, PayProvider | null> = { yo: "yo", gosentepay: "gosente", cash: "cash", bank: null };
const payProviders = (methods: PartMethod[]) => methods.map((method) => PAY_OF[method]).filter((value): value is PayProvider => value !== null);

function partOf(total: number, paid: number, methods: PartMethod[]) {
  return { total, paid, balance: Math.max(0, total - paid), methods };
}

/** Provider, meal-plan and per-diem requests: waiting for an administrator, or approved and waiting for Finance. */
export async function listProviderApprovals(supabase: Client, who: Approver): Promise<Item[]> {
  const items: Item[] = [];

  if (who.isAdmin) {
    const pending = await supabase
      .from("provider_submission_requests")
      .select("id, request_type, provider_name, phone, amount, description, status, created_at, invoice_number, paper_document_number, requested_payment_method, meal_correction_pending")
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(100);
    if (pending.error) throw pending.error;
    const rows = pending.data ?? [];
    const reviews = rows.length
      ? await supabase.from("procurement_reviews").select("record_id, decision, reviewed_by").eq("source_table", "provider_submission_requests").in("record_id", rows.map((row) => row.id))
      : { data: [], error: null };
    if (reviews.error) throw reviews.error;
    const reviewed = new Map((reviews.data ?? []).map((row) => [row.record_id, row]));
    for (const row of rows) {
      const review = reviewed.get(row.id);
      // The website locks an administrator's decision until Procurement has given its own.
      const cleared = !needsReview(review?.decision);
      const amount = num(row.amount);
      items.push({
        ref: `provider:${row.id}`,
        title: providerTitle(row),
        type: providerLabel(row.request_type),
        requestedBy: row.provider_name || row.phone || "Unknown",
        department: "Procurement",
        amount: amount > 0 ? amount : null,
        description: providerDescription(row),
        stage: "Admin approval",
        submittedAt: iso(row.created_at),
        version: null,
        canApprove: cleared,
        canReject: cleared,
        note: cleared ? null : "Procurement has not reviewed this request yet. It can be decided once they have.",
        approveIsPermanent: false,
        approveLabel: "Approve",
        pay: null,
        confirm: `This approves ${ugx(amount)} for ${row.provider_name || "the provider"} and sends it to Finance to release. A small meal plan may be released automatically.`,
        facts: [
          ...(text(row.phone) ? [{ label: "Pay to", value: String(row.phone) }] : []),
          ...(row.requested_payment_method ? [{ label: "On the paper form", value: row.requested_payment_method === "cash" ? "Cash" : "Mobile money" }] : []),
          ...(review?.decision ? [{ label: "Procurement", value: `${review.decision === "approved" ? "Cleared" : review.decision === "rejected" ? "Rejected" : "Waiting"}${review.reviewed_by ? ` by ${review.reviewed_by}` : ""}` }] : []),
        ],
      });
    }
  }

  if (who.canApproveFinance) {
    const reply = await ask(supabase, "process-provider-submission", { action: "finance_list" });
    if (reply.kind === "none") throw new Error("Provider payments could not be read");
    const rows = reply.kind === "answer" && reply.data["ok"] === true ? ((reply.data["submissions"] ?? []) as Row[]) : [];
    const paid = await partsPaid(supabase, "provider", rows.map((row) => String(row["id"])));
    for (const row of rows) {
      const id = String(row["id"]);
      const total = num(row["admin_approved_amount"] ?? row["amount"]) + num(row["admin_approved_charge"]);
      const part = paid.get(id);
      const already = part?.paid ?? 0;
      const methods = partMethods("provider", text(row["requested_payment_method"]));
      const phone = text(row["phone"]);
      items.push({
        ref: `provider:${id}`,
        title: providerTitle({ request_type: text(row["request_type"]), provider_name: text(row["provider_name"]) }),
        type: providerLabel(text(row["request_type"])),
        requestedBy: text(row["provider_name"]) ?? phone ?? "Unknown",
        department: "Procurement",
        amount: total,
        description: text(row["description"]),
        stage: "Finance",
        submittedAt: iso(row["created_at"]),
        // A meal plan corrected by Procurement since it was read is refused by the payment service.
        version: String(num(row["meal_revision"])),
        canApprove: already === 0,
        canReject: already === 0,
        note: already > 0 ? `${ugx(already)} is already paid. Pay the balance of ${ugx(Math.max(0, total - already))}.` : null,
        approveIsPermanent: false,
        approveLabel: "Pay in full",
        pay: { recipient: text(row["provider_name"]) ?? "Provider", phone: payPhone(phone) ? phone : null, needsRef: false, methods: payProviders(methods), canChangePhone: !row["requested_payment_method"] },
        part: part?.closed ? null : partOf(total, already, methods),
        facts: [
          ...(phone ? [{ label: "Pay to", value: phone }] : []),
          ...(text(row["admin_approved_by_name"]) ? [{ label: "Approved by", value: String(row["admin_approved_by_name"]) }] : []),
          ...(row["requested_payment_method"] ? [{ label: "On the paper form", value: row["requested_payment_method"] === "cash" ? "Cash" : "Mobile money" }] : []),
        ],
      });
    }
  }
  return items;
}

/** Administrators' wallet operations an administrator approved, waiting for Finance to release. */
export async function listWalletOpApprovals(supabase: Client, who: Approver): Promise<Item[]> {
  if (!who.canApproveFinance) return [];
  const reply = await ask(supabase, "admin-wallet-operation", { action: "finance_list" });
  if (reply.kind === "none") throw new Error("Wallet operations could not be read");
  const rows = reply.kind === "answer" && reply.data["ok"] === true ? ((reply.data["operations"] ?? []) as Row[]).filter((row) => row["status"] === "awaiting_finance") : [];
  const paid = await partsPaid(supabase, "wallet_op", rows.filter((row) => row["operation_type"] === "withdraw").map((row) => String(row["id"])));
  return rows.map((row) => {
    const id = String(row["id"]);
    const kind = String(row["operation_type"] ?? "operation");
    const withdraw = kind === "withdraw";
    const amount = num(row["amount"]);
    const person = text(row["target_name"]) ?? text(row["target_email"]) ?? "Staff member";
    const phone = text(row["destination_phone"]);
    const already = paid.get(id)?.paid ?? 0;
    const methods = partMethods("wallet_op");
    // Whoever created or approved it cannot also release it; the service refuses, so it is not offered.
    const mine = [row["initiated_by_email"], row["approved_by_email"]].some((email) => typeof email === "string" && email.trim().toLowerCase() === who.email);
    return {
      ref: `walletop:${id}`,
      title: `Wallet ${withdraw ? "withdrawal" : kind} for ${person}`,
      type: "Admin wallet operation",
      requestedBy: text(row["initiated_by_name"]) ?? "Administrator",
      department: "Administration",
      amount,
      description: text(row["reason"]),
      stage: "Finance",
      submittedAt: iso(row["created_at"]),
      version: null,
      canApprove: !mine && already === 0,
      canReject: already === 0,
      note: mine ? "You created or approved this one, so another Finance officer must release it." : already > 0 ? `${ugx(already)} is already paid. Pay the balance of ${ugx(Math.max(0, amount - already))}.` : null,
      approveIsPermanent: false,
      approveLabel: withdraw ? "Pay in full" : "Release",
      pay: withdraw ? { recipient: person, phone: payPhone(phone) ? phone : null, needsRef: false, methods: payProviders(methods) } : null,
      part: withdraw && !mine ? partOf(amount, already, methods) : null,
      confirm: withdraw ? null : `This carries out the ${kind} of ${ugx(amount)} on ${person}'s wallet now.`,
      facts: [
        ...(withdraw && phone ? [{ label: "Pay to", value: phone }] : []),
        ...(text(row["destination_email"]) ? [{ label: "To", value: String(row["destination_email"]) }] : []),
        ...(text(row["approved_by_name"]) ? [{ label: "Approved by", value: String(row["approved_by_name"]) }] : []),
      ],
    } satisfies Item;
  });
}

interface Decision {
  decision: "approve" | "reject";
  reason: string;
  version?: string | null | undefined;
  provider?: PayProvider | undefined;
  shownAmount?: number | undefined;
  phone?: string | undefined;
}

export async function decideProvider(supabase: Client, who: Approver, id: string, input: Decision) {
  // The stage is read from the saved request, as the caller is allowed to see it.
  const admin = who.isAdmin ? await supabase.from("provider_submission_requests").select("id, status, amount, provider_name").eq("id", id).maybeSingle() : null;
  if (admin?.error) throw admin.error;
  const pending = admin?.data?.status === "pending";

  if (pending) {
    if (input.decision === "reject") {
      const reply = await ask(supabase, "process-provider-submission", { submissionId: id, action: "reject", rejectionReason: input.reason });
      if (reply.kind !== "answer") return refused("We could not tell whether the rejection was saved. Refresh the list before trying again.");
      return reply.data["ok"] === true ? { ok: true, message: "Request rejected. No money was paid." } : refused(text(reply.data["error"]) ?? "This request could not be rejected.");
    }
    const review = await supabase.from("procurement_reviews").select("decision").eq("source_table", "provider_submission_requests").eq("record_id", id).maybeSingle();
    if (review.error) throw review.error;
    if (needsReview(review.data?.decision)) return refused("Procurement has not reviewed this request yet.");
    const amount = num(admin?.data?.amount);
    if (input.shownAmount !== undefined && input.shownAmount !== amount) return refused("The amount on this request has changed. Refresh the list and look at it again.");
    const reply = await ask(supabase, "process-provider-submission", { submissionId: id, action: "send_to_finance", withdrawCharge: 0 });
    if (reply.kind !== "answer") return refused("We could not tell whether the approval was saved. Refresh the list before trying again.");
    if (reply.data["ok"] !== true) return refused(text(reply.data["error"]) ?? "This request could not be approved.");
    return { ok: true, message: reply.data["autoApproved"] === true ? "Approved. The system released this meal plan automatically." : "Approved. Sent to Finance to release." };
  }

  // Approved by an administrator: Finance releases it in full, or rejects it.
  if (!who.canApproveFinance) return refused("This request is no longer waiting for your decision. Refresh the list.");
  const revision = Number.isInteger(Number(input.version)) ? Number(input.version) : 0;
  if (input.decision === "reject") {
    const reply = await ask(supabase, "process-provider-submission", { submissionId: id, action: "reject", rejectionReason: input.reason, revision });
    if (reply.kind !== "answer") return refused("We could not tell whether the rejection was saved. Refresh the list before trying again.");
    return reply.data["ok"] === true ? { ok: true, message: "Request rejected. No money was paid out." } : refused(text(reply.data["error"]) ?? "This request could not be rejected.");
  }
  if (!input.provider) return refused("Choose how to pay this request.");
  const paymentMode = input.provider === "yo" ? "momo" : input.provider;
  const typed = input.phone?.trim();
  if (typed && input.provider !== "cash" && !payPhone(typed)) return refused("Enter a valid mobile money number.");
  const reply = await ask(supabase, "process-provider-submission", { submissionId: id, action: "finance_release", paymentMode, revision, ...(typed && input.provider !== "cash" ? { payPhone: typed } : {}) });
  const read = readReleaseAnswer(reply.kind === "answer" ? reply.data : null, input.provider === "cash");
  return read.state === "refused" ? refused(read.message) : { ok: true, message: read.message };
}

export async function decideWalletOpRelease(supabase: Client, who: Approver, id: string, input: Decision) {
  if (!who.canApproveFinance) return refused("Only Finance can release this operation.");
  if (input.decision === "reject") {
    const reply = await ask(supabase, "admin-wallet-operation", { action: "reject", operation_id: id, rejected_reason: input.reason });
    const read = readWalletOpAnswer(reply.kind === "answer" ? reply.data : null, "reject");
    return read.state === "refused" ? refused(read.message) : { ok: true, message: read.message };
  }
  // A withdrawal names how it is paid, and Finance may type the number it goes to.
  const method = input.provider === "gosente" ? "gosentepay" : input.provider;
  const typed = input.phone?.trim();
  if (typed && method && method !== "cash" && !payPhone(typed)) return refused("Enter a valid mobile money number.");
  const reply = await ask(supabase, "admin-wallet-operation", { action: "finance_release", operation_id: id, ...(method ? { payout_method: method } : {}), ...(typed && method && method !== "cash" ? { destination_phone: payPhone(typed) } : {}) });
  const read = readWalletOpAnswer(reply.kind === "answer" ? reply.data : null, "run");
  return read.state === "refused" ? refused(read.message) : { ok: true, message: read.message };
}

const SOURCE_OF: Record<string, PartSource> = { provider: "provider", walletop: "wallet_op", request: "expense" };

/**
 * Pays part of an approved payment, or its balance, through the website's part-payment service: one attempt, as the
 * signed-in Finance approver. The totals, the balance and the payee's number are the service's own saved figures;
 * the phone only says how much and how, and what balance it was shown.
 */
export async function payPart(supabase: Client, who: Approver, input: z.infer<typeof PartPaymentInput>) {
  const state = (kind: "done" | "unknown" | "refused", message: string) => ({ ok: kind !== "refused", state: kind, message });
  if (!who.canApproveFinance) return state("refused", "Only Finance can record payments.");
  const [kind = "", id = ""] = input.ref.split(":");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return state("refused", "This payment could not be found. Refresh and try again.");

  let source: PartSource | undefined = SOURCE_OF[kind];
  let sourceId = id;
  let hasPhone = true;
  if (kind === "tracked") {
    const tracked = await supabase.from("partial_payments").select("source_type, source_id, payee_phone").eq("id", id).maybeSingle();
    if (tracked.error) throw tracked.error;
    if (!tracked.data) return state("refused", "This payment could not be found. Refresh and try again.");
    source = tracked.data.source_type as PartSource;
    sourceId = tracked.data.source_id;
    hasPhone = !!tracked.data.payee_phone;
  }
  if (!source) return state("refused", "This payment cannot be paid in parts here.");
  if (source === "expense") {
    const request = await supabase.from("approval_requests").select("type, title").eq("id", sourceId).maybeSingle();
    if (request.error) throw request.error;
    // A wallet withdrawal is released whole by the payment service, which takes it from the wallet first.
    if (!request.data || /withdraw/i.test(`${request.data.type ?? ""} ${request.data.title ?? ""}`)) return state("refused", "A wallet withdrawal is released in full, not in parts.");
  }

  const paid = await partsPaid(supabase, source, [sourceId]);
  const saved = paid.get(sourceId);
  if (saved?.closed) return state("refused", "This payment is already closed. Refresh the list.");
  const balance = saved ? Math.max(0, saved.total - saved.paid) : input.shownBalance;
  if (saved && balance !== input.shownBalance) return state("refused", "Another payment was recorded since you opened this. Go back, refresh and look at the balance again.");
  const problem = partPayProblem({ amount: input.amount, balance, method: input.method, allowed: partMethods(source), hasPhone, typedPhone: input.phone?.trim() || undefined });
  if (problem) return state("refused", problem);

  const reply = await ask(supabase, "finance-partial-payment", {
    action: "pay",
    sourceType: source,
    sourceId,
    amount: input.amount,
    method: input.method,
    ...(input.reference ? { reference: input.reference } : {}),
    ...(input.phone?.trim() && (input.method === "yo" || input.method === "gosentepay") ? { phone: input.phone.trim() } : {}),
  });
  const read = readPartPayAnswer(reply.kind === "answer" ? reply.data : null);
  return state(read.state, read.message);
}
