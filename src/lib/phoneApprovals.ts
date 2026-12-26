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
  if (!stage) return null;
  // Leave is decided by administrators in one step, as on the website's Leave Requests page.
  if (isLeaveRequest(row.type)) {
    if (!who.isAdmin || statusKey(row.status) !== "pending") return null;
    return { stage: "admin", canApprove: true, canReject: true, note: null };
  }
  if (stage === "admin" && !who.isAdmin) return null;
  if (stage === "finance" && !who.canApproveFinance) return null;

  const none = (note: string): PhoneActions => ({ stage, canApprove: false, canReject: false, note });
  if (same(row.requestedby, who.email)) return none("You cannot decide your own request.");

  if (stage === "finance") {
    if (same(row.requestedby, who.name) || same(row.requestedby_name, who.name)) {
      return none("You cannot decide your own request.");
    }
    // Approving at the Finance stage releases the payment in the same step.
    return { stage, canApprove: true, canReject: true, note: null };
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

/** How Finance may release a payment from the phone: the website's own choices. */
export const PAY_PROVIDERS = ["gosente", "yo", "cash"] as const;
export type PayProvider = (typeof PAY_PROVIDERS)[number];
export const providerName = (provider: PayProvider) =>
  provider === "gosente" ? "GosentePay" : provider === "yo" ? "Yo Payments" : "cash";

/** Paper requests whose printed reference Finance must enter before paying. */
const PAPER_REF_TYPES = new Set(["cash requisition", "personal expense", "salary request"]);
export const needsPaperRef = (type: string | null | undefined) => PAPER_REF_TYPES.has((type ?? "").trim().toLowerCase());

/** Salary advances are credited to the wallet by the database, so they never wait for a payment release. */
export const paidByDatabase = (type: string | null | undefined) => statusKey(type) === "salary_advance";

/** An approved request whose money has not left yet, or whose last attempt is confirmed failed. */
export function awaitsPayment(row: { status: string | null; type: string | null; payout_status?: string | null }): boolean {
  if (statusKey(row.status) !== "approved" || paidByDatabase(row.type) || isLeaveRequest(row.type)) return false;
  const payout = (row.payout_status ?? "").trim().toLowerCase();
  return payout === "" || payout === "pending" || payout === "failed";
}

/** The saved recipient number in the 256… form mobile money takes, or null when it is not a Ugandan mobile number. */
export function payPhone(saved: string | null | undefined): string | null {
  const digits = (saved ?? "").replace(/[^0-9]/g, "");
  const full = digits.startsWith("0") ? `256${digits.slice(1)}` : digits.length === 9 ? `256${digits}` : digits;
  return /^256\d{9}$/.test(full) ? full : null;
}

/** Why the payment cannot be released as asked, or null. Checked before anything is approved. */
export function payProblem(input: { provider: PayProvider | undefined; type: string | null; phone: string | null | undefined; documentRef: string | undefined; approving: boolean }): string | null {
  if (!input.provider) return "Choose how to pay this request.";
  if (input.approving && needsPaperRef(input.type) && !(input.documentRef ?? "").trim()) {
    return `Enter the reference printed on the ${input.type} paper before paying.`;
  }
  if (input.provider !== "cash" && !payPhone(input.phone)) {
    return "Enter a valid mobile money number to pay to, or pay it in cash.";
  }
  return null;
}

export interface PayResult {
  ok: boolean;
  payout_status?: string | undefined;
  payout_ref?: string | null | undefined;
  error?: string | undefined;
}

/** What the approver reads once the payment was tried. `approved` is whether this step also gave the approval. */
export function payOutcomeLine(result: PayResult | null, provider: PayProvider, approved: boolean): string {
  const lead = approved ? "Approved. " : "";
  const ref = result?.payout_ref ? ` Reference ${result.payout_ref}.` : "";
  if (result?.ok) return provider === "cash" ? `${lead}Recorded as paid in cash.${ref}` : `${lead}Payment sent by ${providerName(provider)}.${ref}`;
  if (!result || result.payout_status === "uncertain") {
    return `${lead}We could not confirm whether the payment went through. Do not pay it again; Finance must check it on the website first.${ref}`;
  }
  // A provider's own reply is not shown raw; our own refusals (an empty treasury account, a part payment) are.
  const error = (result.error ?? "").trim();
  const reason = !error || /^(gosentepay|yo payments)\b/i.test(error) || error.includes("{") ? `${providerName(provider)} did not accept it` : error.replace(/[.\s]+$/, "");
  return `${lead}The payment was not sent: ${reason}. No money left; it is waiting under Awaiting payment.`;
}

/** The email an employee gets about their leave: the same wording the website sends. */
export function leaveDecisionEmail(input: { approved: boolean; leaveType: string | null; days: number; from: string; to: string; note: string | null }) {
  const kind = input.leaveType || "leave";
  const note = input.note?.trim();
  return input.approved
    ? {
        title: "Your Leave Has Been Approved",
        message: `Your ${kind} request has been approved for ${input.days} day${input.days === 1 ? "" : "s"}:\n\n- From: ${input.from}\n- To: ${input.to}${note ? `\n\nNote: ${note}` : ""}\n\nWhile on leave the system will be in read-only mode for your account.`,
      }
    : {
        title: "Leave Request Update",
        message: `Your ${kind} request (${input.from} to ${input.to}) was not approved and has been marked as an expired request.${note ? `\n\nReason: ${note}` : ""}\n\nIf you still need this leave, please submit a new request or contact management.`,
      };
}

/** Annual leave days an employee is entitled to in a year. */
export const ANNUAL_LEAVE_DAYS = 21;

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

// ---- Paying in parts (the website's "Pay part / Pay balance"), recorded by the finance-partial-payment service ----

/** What a part payment is paid against: the service's own source names. */
export type PartSource = "provider" | "withdrawal" | "supplier" | "expense" | "wallet_op";
export const PART_METHODS = ["yo", "gosentepay", "cash", "bank"] as const;
export type PartMethod = (typeof PART_METHODS)[number];

/** Only these can be sent to a phone now; the rest are recorded after the money was handed over. */
const SENDABLE: readonly PartSource[] = ["provider", "withdrawal", "wallet_op"];

/** The ways a part of this payment may be paid. A paper meal form's cash or mobile-money choice is kept. */
export function partMethods(source: PartSource, paperChoice?: string | null): PartMethod[] {
  if (paperChoice === "cash") return ["cash"];
  const send: PartMethod[] = SENDABLE.includes(source) ? ["yo", "gosentepay"] : [];
  if (paperChoice === "mobile_money") return send;
  return [...send, "cash", ...(source === "wallet_op" ? [] : (["bank"] as PartMethod[]))];
}

export const partSends = (method: PartMethod) => method === "yo" || method === "gosentepay";

/** Why a part cannot be paid as typed, or null. The service repeats these against the saved figures. */
export function partPayProblem(entry: { amount: number; balance: number; method: string; allowed: readonly string[]; hasPhone: boolean; typedPhone?: string | undefined }): string | null {
  if (!Number.isInteger(entry.amount) || entry.amount <= 0) return "Enter the amount in whole shillings.";
  if (entry.amount > entry.balance) return `That is more than the balance left (UGX ${entry.balance.toLocaleString("en-US")}).`;
  if (!entry.allowed.includes(entry.method)) return "Choose how this part is paid.";
  if (partSends(entry.method as PartMethod) && entry.typedPhone && !payPhone(entry.typedPhone)) return "Enter a valid mobile money number.";
  if (partSends(entry.method as PartMethod) && !entry.hasPhone && !entry.typedPhone) return "Enter the mobile money number to send this to, or record it as cash or bank.";
  return null;
}

// A payment service's own reply is not shown raw; our own refusals are.
const plainRefusal = (error: unknown, fallback: string) => {
  const text = typeof error === "string" ? error.trim().replace(/\s+/g, " ") : "";
  if (!text || /^(gosentepay|yo payments|yo)\b/i.test(text) || text.includes("{")) return fallback;
  return text.replace(/[.\s]+$/, "").slice(0, 220);
};

export type PayState = "done" | "unknown" | "refused";

/** Reads the part-payment service's answer. Only a stated refusal is a refusal: no answer is "unknown", never a failure. */
export function readPartPayAnswer(reply: unknown): { state: PayState; message: string } {
  const answer = reply && typeof reply === "object" ? (reply as Record<string, unknown>) : null;
  const ugx = (value: unknown) => `UGX ${Math.round(Number(value) || 0).toLocaleString("en-US")}`;
  if (answer?.["ok"] === true) {
    return {
      state: "done",
      message: answer["fullyPaid"] === true ? `Fully paid: ${ugx(answer["total"])}. The payee and the approver were told.` : `Paid ${ugx(answer["paid"])} of ${ugx(answer["total"])}. Balance left ${ugx(answer["balance"])}.`,
    };
  }
  if (answer?.["ok"] === false) return { state: "refused", message: `Nothing was paid: ${plainRefusal(answer["error"], "the payment was not accepted")}.` };
  return { state: "unknown", message: "We could not tell whether this payment went through. Do not pay it again: check the Payment Tracker first." };
}

/** Reads a full release by the provider-payment service the same way. */
export function readReleaseAnswer(reply: unknown, cash: boolean): { state: PayState; message: string } {
  const answer = reply && typeof reply === "object" ? (reply as Record<string, unknown>) : null;
  if (answer?.["ok"] === true) return { state: "done", message: cash ? "Recorded as paid in cash." : "Payment sent." };
  if (answer?.["ok"] === false) return { state: "refused", message: `The payment was not sent: ${plainRefusal(answer["error"], "it was not accepted")}.` };
  return { state: "unknown", message: "We could not confirm whether the payment went through. Do not pay it again; check it on the Payment Tracker first." };
}
