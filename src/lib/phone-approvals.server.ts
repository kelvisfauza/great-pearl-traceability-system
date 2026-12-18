// Server-only: the phone app's approval list and decisions. Every read and decision runs as the signed-in
// caller, so the existing access rules and the shared database checks decide what is allowed.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import type { ApprovalItem } from "./api-schemas/approvals";

import { sendApprovalActionEmailsWith } from "./approvalActionEmails.core";
import {
  adminDecisionSms,
  financeRejectionSms,
  outcomeLine,
  phoneActions,
  stageLabel,
  type Approver,
} from "./phoneApprovals";

type Client = SupabaseClient<Database>;

const REQUEST_COLUMNS =
  "id, type, title, description, amount, department, priority, status, requestedby, requestedby_name, daterequested, created_at, updated_at, details, admin_approved_1_by, disbursement_method, disbursement_phone";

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

  const items: z.input<typeof ApprovalItem>[] = (requests.data ?? []).flatMap((row) => {
    const actions = phoneActions(row, who);
    if (!actions) return [];
    const facts: { label: string; value: string }[] = [];
    const add = (label: string, value: unknown) => {
      const shown = text(value);
      if (shown) facts.push({ label, value: shown });
    };
    add("Priority", row.priority);
    add("Requested on", row.daterequested);
    add("Pay by", row.disbursement_method);
    add("Pay to", row.disbursement_phone);
    add("First approval by", row.admin_approved_1_by);
    return [
      {
        ref: `request:${row.id}`,
        title: row.title || row.type || "Request",
        type: row.type || "Request",
        requestedBy: row.requestedby_name || row.requestedby || "Unknown",
        department: text(row.department),
        amount: amountOf(row.amount),
        description: text(row.description),
        stage: stageLabel(row.status),
        submittedAt: iso(row.created_at),
        version: row.updated_at ?? null,
        canApprove: actions.canApprove,
        canReject: actions.canReject,
        note: actions.note,
        approveIsPermanent: false,
        facts,
      },
    ];
  });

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
        facts: [
          { label: "Record type", value: recordType },
          { label: "Record", value: row.record_id },
        ],
      });
    }
  }
  return { items };
}

interface Decision {
  ref: string;
  decision: "approve" | "reject";
  reason?: string | undefined;
  version?: string | null | undefined;
}

const refused = (message: string) => ({ ok: false, message });
type Shared = { ok?: boolean; status?: string; error?: string } | null;

async function sendSms(supabase: Client, body: Record<string, unknown>) {
  const { error } = await supabase.functions.invoke("send-sms", { body });
  if (error) console.error("Approval text not sent:", error.message);
}

export async function decidePendingApproval(supabase: Client, who: Approver, input: Decision) {
  const [kind, id] = input.ref.split(":");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id) || (kind !== "request" && kind !== "deletion")) {
    return refused("This request could not be found. Refresh and try again.");
  }
  const reason = input.reason?.trim() ?? "";
  if (input.decision === "reject" && !reason) return refused("Give a reason for rejecting this request.");
  const version = input.version ? { p_expected_updated_at: input.version } : {};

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
  const actions = row ? phoneActions(row, who) : null;
  if (!row || !actions) return refused("This request is no longer waiting for your decision. Refresh the list.");
  if (input.decision === "approve" ? !actions.canApprove : !actions.canReject) {
    return refused(actions.note ?? "This request cannot be decided on the phone.");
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
