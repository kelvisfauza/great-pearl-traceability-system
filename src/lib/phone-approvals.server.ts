// Server-only: the phone app's approval list and decisions. Every read and decision runs as the signed-in
// caller, so the existing access rules and the shared database checks decide what is allowed.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { z } from "zod/v4";

import type { Database, Json } from "@/integrations/supabase/types";

import type { ApprovalItem } from "./api-schemas/approvals";

import { sendApprovalActionEmailsWith } from "./approvalActionEmails.core";
import {
  adminDecisionSms,
  ANNUAL_LEAVE_DAYS,
  awaitsPayment,
  financeRejectionSms,
  isLeaveRequest,
  leaveDecisionEmail,
  needsPaperRef,
  outcomeLine,
  payOutcomeLine,
  payPhone,
  payProblem,
  phoneActions,
  stageLabel,
  type Approver,
  type PayProvider,
  type PayResult,
} from "./phoneApprovals";
import { decideLoan, listLoanApprovals } from "./phone-loan-approvals.server";
import { decidePrice, listPriceApprovals } from "./phone-price-approvals.server";
import { decideProvider, decideWalletOpRelease, listProviderApprovals, listWalletOpApprovals, partsPaid } from "./phone-provider-approvals.server";
import { partMethods } from "./phoneApprovals";
import { approvalTrack, myPart } from "./approvalTracker";
import { ugandaDay } from "./priceRequest";
import { isWithdrawalRequest } from "./withdrawalApprovalRules";

type Client = SupabaseClient<Database>;

const REQUEST_COLUMNS =
  "id, type, title, description, amount, department, priority, status, requestedby, requestedby_name, daterequested, created_at, updated_at, details, admin_approved_1_by, disbursement_method, disbursement_phone, payout_status, payout_error";

const ADMIN_STATUSES =
  "status.ilike.pending,status.ilike.pending admin,status.ilike.pending admin 2,status.ilike.pending_admin,status.ilike.pending_admin_2";
const FINANCE_STATUSES = "status.ilike.pending finance,status.ilike.admin approved";

const iso = (value: string | null | undefined) => {
  if (!value) return null;
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
};
const amountOf = (value: unknown) => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
};
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
function detailsOf(value: unknown): Record<string, unknown> {
  let details = value;
  if (typeof details === "string") {
    try {
      details = JSON.parse(details);
    } catch {
      details = null;
    }
  }
  return details && typeof details === "object" ? (details as Record<string, unknown>) : {};
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "22 Dec 2026" from a saved YYYY-MM-DD day.
function dayWords(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return text(value);
  return `${day} ${MONTHS[month - 1] ?? ""} ${year}`;
}

type RequestRow = { disbursement_phone: string | null; requestedby: string | null; requestedby_name: string | null; type: string | null };

// Who is paid and on which saved number: the same fields the payment service reads.
function payOf(row: RequestRow, details: Record<string, unknown>) {
  const saved = text(row.disbursement_phone) ?? text(details["recipient_phone"]) ?? text(details["phone"]);
  return {
    recipient: text(details["recipient_name"]) ?? text(details["employee_name"]) ?? row.requestedby_name ?? row.requestedby ?? "Recipient",
    phone: payPhone(saved) ? saved : null,
    needsRef: needsPaperRef(row.type),
  };
}

// Approved annual leave days per employee this year, as the website's Leave Requests page counts them.
async function annualLeaveUsed(supabase: Client, year: string): Promise<Map<string, number>> {
  const { data, error } = await supabase.from("approval_requests").select("requestedby, details").ilike("type", "leave").ilike("status", "approved").limit(2000);
  if (error) throw error;
  const used = new Map<string, number>();
  for (const row of data ?? []) {
    const details = detailsOf(row.details);
    if (String(details["leave_type"] ?? "").toLowerCase() !== "annual leave") continue;
    if (!String(details["start_date"] ?? "").startsWith(year)) continue;
    const who = (row.requestedby ?? "").toLowerCase();
    used.set(who, (used.get(who) ?? 0) + (Number(details["days"]) || 0));
  }
  return used;
}

export async function approverOf(supabase: Client, staff: { email: string; name: string | null }): Promise<Approver> {
  const [admin, finance] = await Promise.all([
    supabase.rpc("is_current_user_admin"),
    supabase.rpc("can_approve_finance"),
  ]);
  if (admin.error) throw admin.error;
  if (finance.error) throw finance.error;
  return { isAdmin: admin.data === true, canApproveFinance: finance.data === true, email: staff.email, name: staff.name };
}

export async function listPendingApprovals(supabase: Client, who: Approver) {
  if (!who.isAdmin && !who.canApproveFinance) return { items: [] };

  const stages = [who.isAdmin ? ADMIN_STATUSES : null, who.canApproveFinance ? FINANCE_STATUSES : null]
    .filter(Boolean)
    .join(",");
  const requests = await supabase
    .from("approval_requests")
    .select(REQUEST_COLUMNS)
    .or(stages)
    .order("created_at", { ascending: true })
    .limit(200);
  // A failed read is an error, never a queue that looks empty.
  if (requests.error) throw requests.error;

  // What Finance has already paid in parts against the requests at its stage.
  const financeIds = who.canApproveFinance
    ? (requests.data ?? []).filter((row) => !isLeaveRequest(row.type) && phoneActions(row, who)?.stage === "finance").map((row) => row.id)
    : [];
  const parts = await partsPaid(supabase, "expense", financeIds);

  const today = ugandaDay(new Date());
  const leaveUsed = who.isAdmin ? await annualLeaveUsed(supabase, today.slice(0, 4)) : new Map<string, number>();

  const items: z.input<typeof ApprovalItem>[] = (requests.data ?? []).flatMap((row) => {
    const actions = phoneActions(row, who);
    if (!actions) return [];
    // A request this administrator already approved is followed in the tracker, not listed as waiting for them.
    if (actions.note?.startsWith("You gave the first approval")) return [];
    const details = detailsOf(row.details);
    const leave = isLeaveRequest(row.type);
    // Leave whose days have passed is closed as expired by the website, so it is not offered here.
    if (leave && typeof details["end_date"] === "string" && details["end_date"] < today) return [];
    const facts: { label: string; value: string }[] = [];
    const add = (label: string, value: unknown) => {
      const shown = typeof value === "number" ? String(value) : text(value);
      if (shown) facts.push({ label, value: shown });
    };
    if (leave) {
      add("Leave type", details["leave_type"]);
      add("From", dayWords(details["start_date"]));
      add("To", dayWords(details["end_date"]));
      add("Days", details["days"]);
      if (String(details["leave_type"] ?? "").toLowerCase() === "annual leave") {
        const used = leaveUsed.get((row.requestedby ?? "").toLowerCase()) ?? 0;
        add("Annual leave left", `${Math.max(0, ANNUAL_LEAVE_DAYS - used)} of ${ANNUAL_LEAVE_DAYS} days`);
      }
    } else {
      add("Priority", row.priority);
      add("Requested on", row.daterequested);
      add("Pay by", row.disbursement_method);
      add("Pay to", row.disbursement_phone);
      add("First approval by", row.admin_approved_1_by);
    }
    const pays = actions.stage === "finance" && actions.canApprove;
    // A wallet withdrawal is released whole; other requests may be paid in parts, as on the website.
    const partPaid = parts.get(row.id);
    const already = partPaid?.paid ?? 0;
    const total = amountOf(row.amount) ?? 0;
    const inParts = pays && total > 0 && !partPaid?.closed && !/withdraw/i.test(`${row.type ?? ""} ${row.title ?? ""}`);
    return [
      {
        ref: `request:${row.id}`,
        title: leave ? `${text(details["leave_type"]) ?? "Leave"} request` : row.title || row.type || "Request",
        type: row.type || "Request",
        requestedBy: row.requestedby_name || row.requestedby || "Unknown",
        department: text(row.department),
        amount: leave ? null : amountOf(row.amount),
        description: leave ? text(details["reason"]) : text(row.description),
        stage: leave ? "Leave approval" : stageLabel(row.status),
        submittedAt: iso(row.created_at),
        version: row.updated_at ?? null,
        canApprove: actions.canApprove && already === 0,
        canReject: actions.canReject && already === 0,
        note: already > 0 ? `UGX ${already.toLocaleString("en-US")} is already paid. Pay the balance of UGX ${Math.max(0, total - already).toLocaleString("en-US")}.` : actions.note,
        approveIsPermanent: false,
        approveLabel: leave ? "Approve leave" : pays ? "Approve and pay" : "Approve",
        pay: pays ? payOf(row, details) : null,
        part: inParts ? { total, paid: already, balance: Math.max(0, total - already), methods: partMethods("expense") } : null,
        // A withdrawal may be approved or paid at a lower amount; the rest stays in the person's wallet.
        reduce: !leave && actions.canApprove && already === 0 && !text(row.payout_status) && total > LOWEST_REDUCED && isWithdrawalRequest(row.type, details) ? { min: LOWEST_REDUCED, full: total } : null,
        facts,
      },
    ];
  });

  // Approved requests whose money has not left: a payment that failed, or one approved without paying.
  if (who.canApproveFinance) {
    const waiting = await supabase
      .from("approval_requests")
      .select(REQUEST_COLUMNS)
      .ilike("status", "approved")
      .or("payout_status.is.null,payout_status.in.(pending,failed)")
      .order("updated_at", { ascending: false })
      .limit(20);
    if (waiting.error) throw waiting.error;
    for (const row of waiting.data ?? []) {
      if (!awaitsPayment(row)) continue;
      const details = detailsOf(row.details);
      items.push({
        ref: `payout:${row.id}`,
        title: row.title || row.type || "Request",
        type: row.type || "Request",
        requestedBy: row.requestedby_name || row.requestedby || "Unknown",
        department: text(row.department),
        amount: amountOf(row.amount),
        description: text(row.description),
        stage: "Awaiting payment",
        submittedAt: iso(row.created_at),
        version: null,
        canApprove: true,
        canReject: false,
        note: (row.payout_status ?? "").toLowerCase() === "failed" ? "The last payment attempt failed and no money left." : null,
        approveIsPermanent: false,
        approveLabel: "Pay",
        pay: { ...payOf(row, details), needsRef: false },
        facts: text(row.disbursement_phone) ? [{ label: "Pay to", value: String(row.disbursement_phone) }] : [],
      });
    }
  }

  if (who.isAdmin) {
    const deletions = await supabase
      .from("deletion_requests")
      .select("id, table_name, record_id, reason, requested_by, requested_by_department, requested_at, created_at, updated_at")
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(100);
    if (deletions.error) throw deletions.error;
    for (const row of deletions.data ?? []) {
      const own = [who.email, who.name ?? ""].some(
        (mine) => !!mine && mine.trim().toLowerCase() === row.requested_by.trim().toLowerCase(),
      );
      const recordType = row.table_name.replace(/_/g, " ");
      items.push({
        ref: `deletion:${row.id}`,
        title: `Delete a record from ${recordType}`,
        type: "Deletion request",
        requestedBy: row.requested_by,
        department: text(row.requested_by_department),
        amount: null,
        description: text(row.reason),
        stage: "Deletion request",
        submittedAt: iso(row.requested_at ?? row.created_at),
        version: row.updated_at ?? null,
        canApprove: !own,
        canReject: true,
        note: own ? "You cannot approve your own deletion request." : null,
        approveIsPermanent: true,
        approveLabel: "Approve",
        pay: null,
        facts: [
          { label: "Record type", value: recordType },
          { label: "Record", value: row.record_id },
        ],
      });
    }
  }
  const [loans, prices, providers, walletOps] = await Promise.all([
    listLoanApprovals(supabase, who),
    listPriceApprovals(supabase, who),
    listProviderApprovals(supabase, who),
    listWalletOpApprovals(supabase, who),
  ]);
  items.push(...providers, ...walletOps, ...prices, ...loans);
  return { items };
}

/** The least a withdrawal may be lowered to, as the database checks it. */
const LOWEST_REDUCED = 2000;

const TRACKER_COLUMNS =
  "id, type, title, status, amount, created_at, updated_at, details, requestedby, requestedby_name, admin_approved_at, admin_approved_by, admin_approved_1_by, admin_approved_2_at, admin_approved_2_by, requires_three_approvals, finance_approved_at, finance_approved_by, finance_review_by, payout_status, payout_provider, payout_completed_at, rejection_reason, rejection_comments, disbursement_method";
const TRACKER_DAYS = 30;

/** Requests the caller approved in the last month, those still moving first. */
export async function listApprovalTracker(supabase: Client, who: Approver) {
  if (!who.isAdmin && !who.canApproveFinance) return { items: [] };
  const since = new Date(Date.now() - TRACKER_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase.from("approval_requests").select(TRACKER_COLUMNS).gte("updated_at", since).order("updated_at", { ascending: false }).limit(500);
  if (error) throw error;
  const items = (data ?? []).flatMap((row) => {
    const part = myPart(row, who);
    if (!part) return [];
    const track = approvalTrack(row);
    return [{ id: row.id, title: row.title || row.type || "Request", requestedBy: row.requestedby_name || row.requestedby || "Unknown", amount: amountOf(row.amount), myPart: part, updatedAt: iso(row.updated_at), ...track }];
  });
  const moving = (item: { state: string }) => (item.state === "waiting" || item.state === "checking" ? 1 : 0);
  items.sort((a, b) => moving(b) - moving(a));
  return { items: items.slice(0, 80) };
}

interface Decision {
  ref: string;
  decision: "approve" | "reject";
  reason?: string | undefined;
  version?: string | null | undefined;
  provider?: PayProvider | undefined;
  documentRef?: string | undefined;
  cashSource?: "bank" | "office" | undefined;
  phone?: string | undefined;
  shownAmount?: number | undefined;
  payAmount?: number | undefined;
}

const refused = (message: string) => ({ ok: false, message });
type Shared = { ok?: boolean; status?: string; error?: string } | null;

async function sendSms(supabase: Client, body: Record<string, unknown>) {
  const { error } = await supabase.functions.invoke("send-sms", { body });
  if (error) console.error("Approval text not sent:", error.message);
}

export async function decidePendingApproval(supabase: Client, who: Approver, input: Decision) {
  const [kind, id] = input.ref.split(":");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id) || (kind !== "request" && kind !== "deletion" && kind !== "payout" && kind !== "loan" && kind !== "price" && kind !== "provider" && kind !== "walletop")) {
    return refused("This request could not be found. Refresh and try again.");
  }
  const reason = input.reason?.trim() ?? "";
  if (input.decision === "reject" && !reason) return refused("Give a reason for rejecting this request.");
  let version: { p_expected_updated_at?: string } = input.version ? { p_expected_updated_at: input.version } : {};

  if (kind === "provider") return decideProvider(supabase, who, id, { decision: input.decision, reason, version: input.version, provider: input.provider, shownAmount: input.shownAmount, phone: input.phone });
  if (kind === "walletop") return decideWalletOpRelease(supabase, who, id, { decision: input.decision, reason, provider: input.provider, phone: input.phone });
  if (kind === "price") return decidePrice(supabase, who, id, { decision: input.decision, reason, version: input.version });
  if (kind === "loan") return decideLoan(supabase, who, id, { decision: input.decision, reason, version: input.version, shownAmount: input.shownAmount });

  if (kind === "deletion") {
    if (!who.isAdmin) return refused("Only active administrators can decide deletion requests.");
    const { data, error } = await supabase.rpc("decide_deletion_request", {
      p_request_id: id,
      p_decision: input.decision,
      ...(input.decision === "reject" ? { p_comments: reason } : {}),
      ...version,
    });
    if (error) throw error;
    const result = data as Shared;
    if (!result?.ok) return refused(result?.error || "This deletion request could not be decided.");
    return { ok: true, message: input.decision === "approve" ? "Deletion approved" : "Deletion request rejected" };
  }

  const current = await supabase.from("approval_requests").select(REQUEST_COLUMNS).eq("id", id).maybeSingle();
  if (current.error) throw current.error;
  const row = current.data;

  // Paying a request that was approved earlier: no new approval, only the payment.
  if (kind === "payout") {
    if (!who.canApproveFinance) return refused("Only Finance can release payments.");
    if (input.decision !== "approve") return refused("An approved request cannot be rejected here.");
    if (!row || !awaitsPayment(row)) return refused("This request is no longer waiting for payment. Refresh the list.");
    const pay = payOf(row, detailsOf(row.details));
    // Finance may type another number; the payment service saves the change with their name.
    if (input.phone?.trim()) pay.phone = input.phone.trim();
    const problem = payProblem({ provider: input.provider, type: row.type, phone: pay.phone, documentRef: input.documentRef, approving: false });
    if (problem || !input.provider) return refused(problem ?? "Choose how to pay this request.");
    return { ok: true, message: payOutcomeLine(await releasePayment(supabase, who, row.id, input.provider, pay.phone, input.cashSource), input.provider, false) };
  }

  if (row && isLeaveRequest(row.type)) return decideLeave(supabase, who, row, input.decision, reason);

  const actions = row ? phoneActions(row, who) : null;
  if (!row || !actions) return refused("This request is no longer waiting for your decision. Refresh the list.");
  if (input.decision === "approve" ? !actions.canApprove : !actions.canReject) {
    return refused(actions.note ?? "This request cannot be decided on the phone.");
  }

  // Approving at the Finance stage releases the payment, so everything the payment needs is checked first:
  // nothing is approved that could not then be paid.
  const paying = actions.stage === "finance" && input.decision === "approve";
  const pay = paying ? payOf(row, detailsOf(row.details)) : null;
  if (pay && input.phone?.trim()) pay.phone = input.phone.trim();
  const documentRef = input.documentRef?.trim() ?? "";
  if (pay) {
    const problem = payProblem({ provider: input.provider, type: row.type, phone: pay.phone, documentRef, approving: true });
    if (problem) return refused(problem);
    if (pay.needsRef) {
      const known = await supabase.from("expense_template_refs").select("ref").eq("ref", documentRef).maybeSingle();
      if (known.error) throw known.error;
      if (!known.data) return refused(`Reference "${documentRef}" was never issued by the system, so this request cannot be paid.`);
    }
  }

  // Approved or paid at a lower amount: the database lowers the request first, under its own checks, and
  // the rest stays in the person's wallet. The decision below then runs on the lowered request.
  if (input.decision === "approve" && input.payAmount !== undefined && input.payAmount < (Number(row.amount) || 0)) {
    const lowered = await supabase.rpc("set_withdrawal_approved_amount", { p_request_id: id, p_amount: input.payAmount, ...version });
    if (lowered.error) throw lowered.error;
    const answer = lowered.data as { ok?: boolean; error?: string; updated_at?: string } | null;
    if (!answer?.ok) return refused(answer?.error || "The amount could not be lowered. Refresh and try again.");
    version = answer.updated_at ? { p_expected_updated_at: answer.updated_at } : {};
    row.amount = input.payAmount;
  }

  // The shared checks: role, own-request and repeat-approver blocks, second-Admin threshold, row lock, audit.
  const args = { p_request_id: id, p_decision: input.decision, ...(reason ? { p_reason: reason } : {}), ...version };
  const { data, error } =
    actions.stage === "admin"
      ? await supabase.rpc("decide_admin_approval", args)
      : await supabase.rpc("decide_finance_approval", args);
  if (error) throw error;
  const result = data as Shared;
  if (!result?.ok) return refused(result?.error || "This request could not be decided. Refresh and try again.");
  const newStatus = result.status ?? "";

  // What the website does after the same decision. None of it can undo the saved decision.
  const approverName = who.name || "Admin";
  const details = detailsOf(row.details);
  const followUps: Promise<unknown>[] = [];
  const requester = await supabase.from("employees").select("phone, name").eq("email", row.requestedby).maybeSingle();

  if (actions.stage === "admin") {
    if (newStatus === "Pending Finance") {
      followUps.push(
        sendApprovalActionEmailsWith(
          supabase,
          {
            requestId: row.id,
            requestTitle: row.title || "Approval request",
            requestType: row.type || "Request",
            requestedBy: row.requestedby || "",
            requestedByName: row.requestedby_name || row.requestedby || "",
            department: row.department || "",
            amount: Number(row.amount) || 0,
            priority: row.priority || "High",
            description: `Approved by Admin (${approverName}) — awaiting Finance release. ${row.description || ""}`.trim(),
            dateRequested: row.daterequested || "",
          },
          "finance",
        ),
      );
    }
    if (newStatus === "Approved" || newStatus === "Rejected") {
      followUps.push(Promise.resolve(supabase.rpc("invalidate_request_tokens", { p_request_id: row.id })));
    }
    const isAdvance = row.type === "Salary Advance" && details["advance_type"] === "salary_advance";
    if (requester.data?.phone) {
      followUps.push(
        sendSms(supabase, {
          phone: requester.data.phone,
          message: adminDecisionSms({
            requesterName: requester.data.name,
            type: row.type || "Request",
            amount: row.amount,
            adminName: approverName,
            decision: input.decision,
            newStatus,
            reason,
            beneficiaryName: isAdvance ? text(details["employee_name"]) : null,
          }),
          userName: requester.data.name,
          messageType: input.decision === "approve" ? "admin_approval" : "rejection",
          triggeredBy: "Admin Approval System",
          requestId: row.id,
          department: row.department,
          recipientEmail: row.requestedby,
        }),
      );
    }
    // The wallet credit for a salary advance is made by the database; the recipient only gets the text.
    const advanceEmail = text(details["employee_email"]);
    if (isAdvance && newStatus === "Approved" && advanceEmail) {
      const recipient = await supabase.from("employees").select("phone, name").eq("email", advanceEmail).maybeSingle();
      if (recipient.data?.phone) {
        followUps.push(
          sendSms(supabase, {
            phone: recipient.data.phone,
            message: `Dear ${recipient.data.name}, your salary advance of UGX ${Number(details["advance_amount"]).toLocaleString("en-US")} has been APPROVED and DISBURSED to your wallet. Minimum monthly payment: UGX ${Number(details["minimum_payment"]).toLocaleString("en-US")}. This will be deducted from your future salary. Great Agro Coffee.`,
            userName: recipient.data.name,
            messageType: "approval",
            triggeredBy: "Salary Advance System",
            department: "HR",
            recipientEmail: advanceEmail,
          }),
        );
      }
    }
    const now = new Date().toISOString();
    followUps.push(
      Promise.resolve(
        supabase.from("workflow_steps").insert({
          payment_id: text(details["paymentId"]) ?? row.id,
          quality_assessment_id: text(details["qualityAssessmentId"]),
          from_department: "Admin",
          to_department: input.decision === "approve" ? "Operations" : row.department,
          action: input.decision === "approve" ? "approved" : "rejected",
          reason: reason || null,
          processed_by: "Operations Manager",
          status: "completed",
          timestamp: now,
          created_at: now,
          updated_at: now,
        }),
      ),
    );
  } else if (paying && pay && input.provider) {
    if (pay.needsRef) {
      // The paper reference is spent on this request, as the website records it.
      followUps.push(
        Promise.resolve(
          supabase
            .from("expense_template_refs")
            .update({ used: true, used_at: new Date().toISOString(), used_by: who.name || who.email, request_id: row.id })
            .eq("ref", documentRef),
        ),
      );
    }
    if (requester.data?.phone) {
      followUps.push(
        sendSms(supabase, {
          phone: requester.data.phone,
          message: `Dear ${requester.data.name}, Your ${row.type} request for UGX ${Number(row.amount).toLocaleString("en-US")} has been FULLY APPROVED by Finance. Payment will be processed shortly.`,
          userName: requester.data.name,
          messageType: "request_approved",
        }),
      );
    }
    await Promise.allSettled(followUps);
    // The approval is saved; the payment is one attempt by the existing payment service, never repeated here.
    return { ok: true, message: payOutcomeLine(await releasePayment(supabase, who, row.id, input.provider, pay.phone, input.cashSource), input.provider, true) };
  } else if (requester.data?.phone) {
    followUps.push(
      sendSms(supabase, {
        phone: requester.data.phone,
        message: financeRejectionSms({
          requesterName: requester.data.name,
          type: row.type || "Request",
          amount: row.amount,
          reason,
        }),
        userName: requester.data.name,
        messageType: "request_rejected",
      }),
    );
  }
  await Promise.allSettled(followUps);

  return { ok: true, message: outcomeLine(input.decision, newStatus) };
}

/**
 * One payment attempt through the website's own payment service, called as the signed-in Finance approver.
 * That service secures the money, refuses a payment already in progress or sent, and records the outcome;
 * an answer that never arrives is reported as unknown, never as a failure, so nobody pays twice.
 */
async function releasePayment(supabase: Client, who: Approver, requestId: string, provider: PayProvider, phone: string | null, cashSource?: "bank" | "office"): Promise<PayResult | null> {
  try {
    const { data, error } = await supabase.functions.invoke("disburse-approval-request", {
      // An older phone build sends no cash source; the payout is then listed in Treasury to be answered later.
      body: { request_id: requestId, provider, phone: phone ?? "", actor_email: who.email, ...(provider === "cash" && cashSource ? { cash_source: cashSource } : {}) },
    });
    if (error || !data || typeof data !== "object") {
      console.error("Payment release gave no clear answer:", error?.message);
      return null;
    }
    const answer = data as { ok?: boolean; payout_status?: string; payout_ref?: string | null; error?: string };
    // A refusal before anything was tried (already in progress, part-paid, not approved) carries no status.
    return { ok: answer.ok === true, payout_status: answer.payout_status ?? (answer.ok ? "sent" : "failed"), payout_ref: answer.payout_ref ?? null, error: answer.error };
  } catch (error) {
    console.error("Payment release failed to answer:", error);
    return null;
  }
}

type LeaveRow = { id: string; status: string | null; requestedby: string | null; details: unknown };

/** The website's Leave Requests decision: saved only while the request is still pending, then the employee is emailed. */
async function decideLeave(supabase: Client, who: Approver, row: LeaveRow, decision: "approve" | "reject", reason: string) {
  if (!who.isAdmin) return refused("Only administrators decide leave requests.");
  const previous = detailsOf(row.details);
  const now = new Date().toISOString();
  const details: Record<string, unknown> = { ...previous, approval_note: reason || previous["approval_note"], decided_by: who.email, decided_at: now, confirmation_email_sent: false };
  const stored = details as Json;
  const change = supabase.from("approval_requests");
  const saved = await (decision === "approve"
    ? change.update({ status: "approved", admin_approved: true, finance_approved: true, details: stored, updated_at: now })
    : change.update({ status: "expired", details: stored, updated_at: now })
  )
    .eq("id", row.id)
    .ilike("status", "pending")
    .select("id");
  if (saved.error) throw saved.error;
  if (!saved.data?.length) return refused("This leave request was already decided. Refresh the list.");

  const person = row.requestedby ? await supabase.from("employees").select("name").eq("email", row.requestedby).maybeSingle() : null;
  const email = leaveDecisionEmail({
    approved: decision === "approve",
    leaveType: text(details["leave_type"]),
    days: Number(details["days"]) || 0,
    from: dayWords(details["start_date"]) ?? "",
    to: dayWords(details["end_date"]) ?? "",
    note: text(details["approval_note"]),
  });
  const sent = await supabase.functions.invoke("send-transactional-email", {
    body: {
      templateName: "general-notification",
      recipientEmail: row.requestedby,
      idempotencyKey: `leave-${decision === "approve" ? "approved" : "rejected"}-${row.id}`,
      templateData: { title: email.title, recipientName: person?.data?.name?.split(" ")[0] || "there", message: email.message },
    },
  });
  const emailed = !sent.error && (sent.data as { ok?: boolean } | null)?.ok !== false;
  if (emailed) {
    await supabase.from("approval_requests").update({ details: { ...details, confirmation_email_sent: true, confirmation_email_at: new Date().toISOString() } as Json }).eq("id", row.id);
  } else console.error("Leave decision email not sent:", sent.error?.message);
  const done = decision === "approve" ? "Leave approved" : "Leave rejected";
  return { ok: true, message: emailed ? `${done}. The employee was emailed.` : `${done}, but the email did not go. Resend it from Leave Requests on the website.` };
}
