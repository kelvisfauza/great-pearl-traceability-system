// Which pending requests the phone app may decide, and the texts it sends afterwards.
// The decision itself always runs in the shared database checks (decide_admin_approval,
// decide_finance_approval, decide_deletion_request); these rules only keep the phone from offering
// a decision whose follow-up work exists only on the website.
import { statusKey } from "./navigationActionCounts";

export type ApprovalStage = "admin" | "finance";

const ADMIN_STAGE = new Set(["pending", "pending_admin", "pending_admin_2"]);
const FINANCE_STAGE = new Set(["pending_finance", "admin_approved"]);

/** Request types whose approval starts extra work that only the website runs. */
const WEBSITE_ONLY_TYPES = new Set(["edit_request", "monthly_allowance_prepayment"]);

export function approvalStage(status: string | null | undefined): ApprovalStage | null {
  const key = statusKey(status);
  if (ADMIN_STAGE.has(key)) return "admin";
  if (FINANCE_STAGE.has(key)) return "finance";
  return null;
}

export function stageLabel(status: string | null | undefined): string {
  const key = statusKey(status);
  if (key === "pending_admin_2") return "Second Admin approval";
  if (ADMIN_STAGE.has(key)) return "Admin approval";
  if (FINANCE_STAGE.has(key)) return "Finance";
  return "Handled";
}

export const isLeaveRequest = (type: string | null | undefined) => statusKey(type) === "leave";

export interface PendingRequestRow {
  status: string | null;
  type: string | null;
  requestedby: string | null;
  requestedby_name?: string | null;
  admin_approved_1_by?: string | null;
}

export interface Approver {
  isAdmin: boolean;
  canApproveFinance: boolean;
  email: string;
  name: string | null;
}

export interface PhoneActions {
  stage: ApprovalStage;
  canApprove: boolean;
  canReject: boolean;
  /** Why a decision is not offered, in the approver's words; null when both are offered. */
  note: string | null;
}

const same = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** What this approver may do with this request on the phone, or null when it is not theirs to see here. */
export function phoneActions(row: PendingRequestRow, who: Approver): PhoneActions | null {
  const stage = approvalStage(row.status);
  if (!stage || isLeaveRequest(row.type)) return null;
  if (stage === "admin" && !who.isAdmin) return null;
  if (stage === "finance" && !who.canApproveFinance) return null;

  const none = (note: string): PhoneActions => ({ stage, canApprove: false, canReject: false, note });
  if (same(row.requestedby, who.email)) return none("You cannot decide your own request.");

  if (stage === "finance") {
    if (same(row.requestedby, who.name) || same(row.requestedby_name, who.name)) {
      return none("You cannot decide your own request.");
    }
    return {
      stage,
      canApprove: false,
      canReject: true,
      note: "Approving releases the payment, so approve and pay this one on the website.",
    };
  }

  if (WEBSITE_ONLY_TYPES.has(statusKey(row.type))) {
    return none("This kind of request finishes its work on the website. Decide it there.");
  }
  if (
    statusKey(row.status) === "pending_admin_2" &&
    (same(row.admin_approved_1_by, who.name) || same(row.admin_approved_1_by, who.email))
  ) {
    return {
      stage,
      canApprove: false,
      canReject: true,
      note: "You gave the first approval. A different administrator must give the second.",
    };
  }
  return { stage, canApprove: true, canReject: true, note: null };
}

const money = (amount: number | string | null | undefined) =>
  typeof amount === "number" ? amount.toLocaleString("en-US") : String(amount ?? "");

/** The text the requester gets after an Admin decision: the same wording the website sends. */
export function adminDecisionSms(input: {
  requesterName: string;
  type: string;
  amount: number | string | null;
  adminName: string;
  decision: "approve" | "reject";
  newStatus: string;
  reason?: string | null;
  /** Set for a salary advance submitted on someone else's behalf. */
  beneficiaryName?: string | null;
}): string {
  const { requesterName, type, adminName, beneficiaryName } = input;
  const amt = money(input.amount);
  if (input.decision === "reject") {
    const reason = input.reason?.trim() || "Not specified";
    return beneficiaryName
      ? `Dear ${requesterName}, the Salary Advance of UGX ${amt} for ${beneficiaryName} has been REJECTED by ${adminName}. Reason: ${reason}. Great Agro Coffee.`
      : `Dear ${requesterName}, your ${type} request for UGX ${amt} has been REJECTED by ${adminName}. Reason: ${reason}. Great Agro Coffee.`;
  }
  if (beneficiaryName) {
    return `Dear ${requesterName}, the Salary Advance of UGX ${amt} for ${beneficiaryName} has been FULLY APPROVED by ${adminName} and disbursed to their wallet. Great Agro Coffee.`;
  }
  if (input.newStatus === "Approved") {
    return `Dear ${requesterName}, your ${type} request for UGX ${amt} has been FULLY APPROVED by ${adminName}. Great Agro Coffee.`;
  }
  if (input.newStatus === "Pending Finance") {
    return `Dear ${requesterName}, your ${type} request for UGX ${amt} has been APPROVED by Admin (${adminName}) and is awaiting Finance to release the funds. You will be notified once released. Great Agro Coffee.`;
  }
  return `Dear ${requesterName}, your ${type} request for UGX ${amt} has received Admin approval from ${adminName} and awaits a second admin, then Finance release. Great Agro Coffee.`;
}

/** The text the requester gets when Finance rejects: the same wording the website sends. */
export function financeRejectionSms(input: {
  requesterName: string;
  type: string;
  amount: number | string | null;
  reason: string;
}): string {
  return `Dear ${input.requesterName}, Your ${input.type} request for UGX ${money(input.amount)} has been REJECTED by Finance. Reason: ${input.reason}`;
}

/** What the approver reads on the phone once the decision is saved. */
export function outcomeLine(decision: "approve" | "reject", newStatus: string | null): string {
  if (decision === "reject") return "Request rejected";
  const key = statusKey(newStatus);
  if (key === "pending_admin_2") return "Approved. Waiting for a second administrator";
  if (key === "pending_finance") return "Approved. Sent to Finance";
  return "Request approved";
}
