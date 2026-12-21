// Server-only: loan requests in the phone's approvals. The list and both decisions run as the signed-in
// administrator. Approving saves the loan, its installments and the wallet credit together through the
// database routine approve_loan_and_disburse, so a loan is never left approved without its money.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database, Json } from "@/integrations/supabase/types";

import type { ApprovalItem } from "./api-schemas/approvals";
import {
  dayInWords,
  installmentWords,
  LOAN_EVALUATION_FEE,
  loanApprovedSms,
  loanDisbursement,
  loanRejectedSms,
  loanReview,
  loanSchedule,
  loanTypeLabel,
} from "./loanApproval";
import { LOAN_REVIEW_STATUSES } from "./loanApprovalRules";
import type { Approver } from "./phoneApprovals";
import { ugandaDay } from "./priceRequest";

type Client = SupabaseClient<Database>;
type Loan = Database["public"]["Tables"]["loans"]["Row"];

const ugx = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;
const iso = (value: string | null) => {
  const time = value ? new Date(value) : null;
  return time && !Number.isNaN(time.getTime()) ? time.toISOString() : null;
};
const refused = (message: string) => ({ ok: false, message });

function guarantorLine(name: string | null, email: string | null, approved: boolean | null, declined: boolean | null) {
  if (!email) return null;
  return `${name || email}: ${declined ? "declined" : approved ? "approved" : "not yet approved"}`;
}

function repaymentLine(loan: Loan) {
  if (loan.loan_type === "pure_salary") return "Half of the salary each payroll (27th)";
  if (loan.repayment_frequency === "bullet") return `One payment after ${loan.duration_months} month${loan.duration_months === 1 ? "" : "s"}`;
  const words = installmentWords(loan);
  return `${ugx(words.amount)} a ${words.every}, ${words.count} times`;
}

/** Loan requests in the review queue, for administrators only: the website's Admin Requests loan queue. */
export async function listLoanApprovals(supabase: Client, who: Approver): Promise<z.input<typeof ApprovalItem>[]> {
  if (!who.isAdmin) return [];
  const { data, error } = await supabase.from("loans").select("*").in("status", LOAN_REVIEW_STATUSES).order("created_at", { ascending: true }).limit(100);
  // A failed read is an error, never a queue that looks empty.
  if (error) throw error;
  return (data ?? []).flatMap((loan) => {
    const review = loanReview(loan, who);
    if (!review) return [];
    const receives = loanDisbursement(loan);
    const facts: { label: string; value: string }[] = [];
    const add = (label: string, value: string | null) => {
      if (value) facts.push({ label, value });
    };
    add("Goes to wallet", ugx(receives));
    add("Total repayable", ugx(loan.total_repayable));
    add("Repayment", repaymentLine(loan));
    add("Interest rate", `${loan.interest_rate}%`);
    add("Evaluation fee", ugx(LOAN_EVALUATION_FEE));
    add("Risk cover fee", !loan.is_topup && loan.risk_cover_fee > 0 ? ugx(loan.risk_cover_fee) : null);
    if (loan.is_topup) {
      add("Top-up", "Replaces the loan now running");
      add("Paid from top-up", loan.topup_installment_deduction > 0 ? `${ugx(loan.topup_installment_deduction)} for installments due within 7 days` : null);
    }
    add("Guarantor", guarantorLine(loan.guarantor_name, loan.guarantor_email, loan.guarantor_approved, loan.guarantor_declined));
    add("Second guarantor", guarantorLine(loan.guarantor2_name, loan.guarantor2_email, loan.guarantor2_approved, loan.guarantor2_declined));
    add("Terms", loan.terms_accepted && loan.terms_signature?.trim() ? `Signed by ${loan.terms_signature.trim()}` : "Not signed yet");
    if (loan.revision_amount != null) add("Revised terms", loan.revision_signed_at ? "Signed by the borrower" : "Waiting for the borrower's signature");
    return [
      {
        ref: `loan:${loan.id}`,
        title: `${loanTypeLabel(loan.loan_type)}${loan.is_topup ? " top-up" : ""}`,
        type: "Loan request",
        requestedBy: loan.employee_name,
        department: null,
        amount: loan.loan_amount,
        description: null,
        stage: review.stage,
        submittedAt: iso(loan.created_at),
        version: loan.updated_at,
        canApprove: review.canApprove,
        canReject: review.canReject,
        note: review.note,
        approveIsPermanent: false,
        approveLabel: "Approve loan",
        pay: null,
        loan: { receives, borrower: loan.employee_name },
        facts,
      },
    ];
  });
}

interface LoanDecision {
  decision: "approve" | "reject";
  reason: string;
  version?: string | null | undefined;
  /** The amount the approver was shown going to the wallet; nothing is approved unless it still holds. */
  shownAmount?: number | undefined;
}

async function tell(supabase: Client, service: "send-sms" | "send-transactional-email" | "loan-topup-alert", body: Record<string, unknown>) {
  const { error } = await supabase.functions.invoke(service, { body });
  if (error) console.error(`Loan follow-up ${service} not sent:`, error.message);
}

export async function decideLoan(supabase: Client, who: Approver, id: string, input: LoanDecision) {
  if (!who.isAdmin) return refused("Only administrators decide loan requests.");
  const current = await supabase.from("loans").select("*").eq("id", id).maybeSingle();
  if (current.error) throw current.error;
  const loan = current.data;
  const review = loan ? loanReview(loan, who) : null;
  if (!loan || !review) return refused("This loan is no longer waiting for a decision. Refresh the list.");
  const typeLabel = loanTypeLabel(loan.loan_type);

  if (input.decision === "reject") {
    if (!review.canReject) return refused(review.note ?? "This loan cannot be rejected now.");
    // Saved only while the loan is still where it was read, so two administrators cannot both decide.
    const saved = await supabase.from("loans").update({ status: "rejected", admin_rejection_reason: input.reason }).eq("id", loan.id).eq("status", loan.status).select("id");
    if (saved.error) throw saved.error;
    if (!saved.data?.length) return refused("This loan changed while you were deciding. Refresh the list.");
    await Promise.allSettled([
      loan.employee_phone
        ? tell(supabase, "send-sms", { phone: loan.employee_phone, message: loanRejectedSms(loan, input.reason), userName: loan.employee_name, messageType: "loan_rejected" })
        : null,
      tell(supabase, "send-transactional-email", {
        templateName: "loan-rejected",
        recipientEmail: loan.employee_email,
        idempotencyKey: `loan-rejected-${loan.id}`,
        templateData: { employeeName: loan.employee_name, loanAmount: loan.loan_amount.toLocaleString("en-US"), rejectionReason: input.reason, loanType: typeLabel },
      }),
    ]);
    return { ok: true, message: "Loan rejected. The borrower was told." };
  }

  if (!review.canApprove) return refused(review.note ?? "This loan cannot be approved yet.");
  const disbursed = loanDisbursement(loan);
  // Phones that cannot show the amount first never approve a loan.
  if (input.shownAmount === undefined) return refused("Update the app to approve loans on the phone, or approve this one on the website.");
  if (input.shownAmount !== disbursed) return refused("The amount going to the wallet changed since it was shown. Refresh and review the loan again.");

  let salary = 0;
  if (loan.loan_type === "pure_salary") {
    const borrower = await supabase.from("employees").select("salary").eq("email", loan.employee_email).maybeSingle();
    if (borrower.error) throw borrower.error;
    salary = Number(borrower.data?.salary) || 0;
  }
  const schedule = loanSchedule(loan, salary, ugandaDay(new Date()));
  if ("problem" in schedule) return refused(schedule.problem);

  const { data, error } = await supabase.rpc("approve_loan_and_disburse", {
    p_loan_id: loan.id,
    p_expected_updated_at: input.version ?? loan.updated_at,
    p_start_date: schedule.startDate,
    p_end_date: schedule.endDate,
    p_next_deduction_date: schedule.nextDeductionDate,
    p_disbursed: disbursed,
    p_installments: schedule.installments as unknown as Json,
  });
  if (error) {
    console.error("Loan approval refused by the database:", error.message);
    // A refusal raised by the saved loan and treasury checks: everything was undone together.
    if (error.code === "P0001") return refused(`The loan was not approved: ${error.message.replace(/[.\s]+$/, "")}. Nothing was saved and no money moved.`);
    if (error.code) return refused("The loan could not be approved. Nothing was saved and no money moved. Try again, or approve it on the website.");
    // No answer came back. The loan can only ever be paid once, so reading the list again shows what happened.
    return refused("We could not confirm whether the loan was approved. Refresh the list: if the loan is gone it was approved, and it cannot be paid twice.");
  }
  const result = data as { ok?: boolean; error?: string; settled?: number } | null;
  if (!result?.ok) return refused(result?.error || "The loan could not be approved. Refresh the list and try again.");

  // What the website sends after the same approval. None of it can undo the saved loan.
  const words = installmentWords(loan);
  const today = dayInWords(schedule.startDate);
  const templateData = {
    employeeName: loan.employee_name,
    loanAmount: loan.loan_amount.toLocaleString("en-US"),
    interestRate: String(loan.interest_rate),
    dailyRate: String(loan.daily_interest_rate || (loan.interest_rate / 30).toFixed(2)),
    durationMonths: String(loan.duration_months),
    totalRepayable: loan.total_repayable.toLocaleString("en-US"),
    installmentAmount: words.amount.toLocaleString("en-US"),
    installmentFrequency: words.every,
    numInstallments: String(words.count),
    firstDeductionDate: dayInWords(schedule.nextDeductionDate),
    guarantorName: loan.guarantor_name || "",
    loanType: typeLabel,
    approvedBy: who.name || "Administration",
    approvalDate: today,
    disbursedAmount: disbursed.toLocaleString("en-US"),
    isTopUp: !!loan.is_topup,
    // The signed agreement PDF is made in the website's browser; a phone approval sends the details without it.
    pdfDownloadUrl: "",
  };
  await Promise.allSettled([
    result.settled ? tell(supabase, "loan-topup-alert", { event: "topup_deducted", loan_id: loan.id }) : null,
    loan.employee_phone
      ? tell(supabase, "send-sms", { phone: loan.employee_phone, message: loanApprovedSms(loan, disbursed, schedule.nextDeductionDate), userName: loan.employee_name, messageType: "loan_approved" })
      : null,
    tell(supabase, "send-transactional-email", { templateName: "loan-approval-details", recipientEmail: loan.employee_email, idempotencyKey: `loan-approval-${loan.id}`, templateData }),
    loan.guarantor_email
      ? tell(supabase, "send-transactional-email", {
          templateName: "loan-approval-details",
          recipientEmail: loan.guarantor_email,
          idempotencyKey: `loan-approval-guarantor-${loan.id}`,
          templateData: { ...templateData, isGuarantorCopy: true },
        })
      : null,
  ]);
  return { ok: true, message: `Loan approved. ${ugx(disbursed)} is in ${loan.employee_name}'s wallet.` };
}
