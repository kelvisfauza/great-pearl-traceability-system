// The administrators' loan tracker for the phone. Reads run as the signed-in administrator, so the saved loan
// records decide who sees what; every money rule (asking for a wallet repayment, the borrower's approval,
// waiving a penalty) is decided and saved inside the database routines, never here.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { DecideRepaymentRequestOutput, LoanActionOutput, LoanTrackerLoanOutput, LoanTrackerOutput, MyRepaymentRequestsOutput } from "./api-schemas/loan-tracker";
import { COLLECTION_WAIT_MS, daysAhead, installmentOpen, installmentOverdue, installmentOwed, nextRepayment, repaymentAmountProblem, ugandaMobile, ugandaToday, type OpenInstallment } from "./loanTracker";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
const num = (value: unknown) => Math.round(Number(value) || 0);
const stamp = (value: string) => new Date(value).toISOString();
const answer = (value: unknown) => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});

/** Administrators only, as the website's tracker; canWaive is the Super Admin, who alone may waive penalties. */
async function requireTrackerAdmin(supabase: Client, userId: string) {
  const [me, admin, superAdmin] = await Promise.all([requireActiveStaff(supabase, userId), supabase.rpc("is_current_user_admin"), supabase.rpc("treasury_is_super_admin")]);
  if (admin.error) throw admin.error;
  if (admin.data !== true) throw apiError(403, "The loan tracker is open to administrators only.");
  return { ...me, canWaive: superAdmin.data === true };
}

const asInstallment = (row: { due_date: string; amount_due: number; amount_paid: number | null; status: string | null }): OpenInstallment => ({
  dueDate: row.due_date,
  amountDue: Number(row.amount_due) || 0,
  amountPaid: Number(row.amount_paid) || 0,
  status: row.status ?? "pending",
});

export async function loanTracker(supabase: Client, userId: string, now: Date = new Date()): Promise<z.infer<typeof LoanTrackerOutput>> {
  const me = await requireTrackerAdmin(supabase, userId);
  const today = ugandaToday(now);
  const { data: loans, error } = await supabase.from("loans").select("id, employee_name, loan_type, remaining_balance, penalty_amount").eq("status", "active").order("employee_name");
  if (error) throw error;
  const ids = (loans ?? []).map((loan) => loan.id);
  const [open, paid] = await Promise.all([
    ids.length === 0
      ? { data: [], error: null }
      : supabase.from("loan_repayments").select("id, loan_id, installment_number, amount_due, amount_paid, due_date, status").in("loan_id", ids).in("status", ["pending", "overdue"]).order("due_date").limit(2000),
    supabase.from("loan_repayments").select("id, loan_id, installment_number, amount_paid, paid_date, deducted_from, loans(employee_name)").eq("status", "paid").not("paid_date", "is", null).order("paid_date", { ascending: false }).order("updated_at", { ascending: false }).limit(50),
  ]);
  if (open.error) throw open.error;
  if (paid.error) throw paid.error;

  const nameOf = new Map((loans ?? []).map((loan) => [loan.id, loan.employee_name?.trim() || "Borrower"]));
  const rowsOf = new Map<string, OpenInstallment[]>();
  for (const row of open.data ?? []) rowsOf.set(row.loan_id, [...(rowsOf.get(row.loan_id) ?? []), asInstallment(row)]);
  const week = daysAhead(today, 7);
  const list = (loans ?? []).map((loan) => {
    const next = nextRepayment(rowsOf.get(loan.id) ?? [], today);
    return { id: loan.id, borrower: nameOf.get(loan.id) ?? "Borrower", type: loan.loan_type ?? "quick", owed: num(loan.remaining_balance), penalty: num(loan.penalty_amount), nextDue: next.dueDate, nextAmount: next.amount, overdue: next.overdue, overdueAmount: next.overdueAmount };
  });
  const upcoming = (open.data ?? []).map((row) => ({ row, facts: asInstallment(row) })).filter(({ facts }) => installmentOpen(facts));
  return {
    canWaive: me.canWaive,
    summary: {
      loans: list.length,
      owed: list.reduce((sum, loan) => sum + loan.owed, 0),
      penalties: list.reduce((sum, loan) => sum + loan.penalty, 0),
      overdue: list.reduce((sum, loan) => sum + loan.overdue, 0),
      overdueAmount: list.reduce((sum, loan) => sum + loan.overdueAmount, 0),
      dueThisWeek: upcoming.filter(({ facts }) => facts.dueDate >= today && facts.dueDate <= week).reduce((sum, { facts }) => sum + installmentOwed(facts), 0),
    },
    // Late loans first, then the ones due soonest.
    loans: list
      .sort((a, b) => b.overdue - a.overdue || (a.nextDue ?? "9999").localeCompare(b.nextDue ?? "9999"))
      .map(({ overdueAmount: _late, ...loan }) => loan),
    upcoming: upcoming.slice(0, 80).map(({ row, facts }) => ({ id: row.id, loanId: row.loan_id, borrower: nameOf.get(row.loan_id) ?? "Borrower", installment: row.installment_number, dueDate: row.due_date, amount: installmentOwed(facts), overdue: installmentOverdue(facts, today) })),
    repayments: (paid.data ?? []).map((row) => ({ id: row.id, loanId: row.loan_id, borrower: row.loans?.employee_name?.trim() || "Borrower", installment: row.installment_number, amount: num(row.amount_paid), paidDate: row.paid_date ?? today, source: row.deducted_from?.trim() || "Repayment" })),
  };
}

const LOAN_COLUMNS = "id, employee_name, employee_email, employee_phone, loan_type, loan_amount, total_repayable, paid_amount, remaining_balance, penalty_amount, status, start_date";

async function loanFor(supabase: Client, id: string) {
  const { data: loan, error } = await supabase.from("loans").select(LOAN_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!loan) throw apiError(404, "This loan could not be found.");
  return loan;
}

/** A mobile-money prompt for this loan sent a short while ago. Read with the server's own key: the saved request belongs to the borrower. */
async function recentCollection(loanId: string, now: Date) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(now.getTime() - COLLECTION_WAIT_MS).toISOString();
  const { data, error } = await supabaseAdmin.from("mobile_money_transactions").select("amount, phone, created_at").eq("transaction_type", "loan_repayment").eq("withdrawal_id", loanId).eq("status", "pending").gte("created_at", since).order("created_at", { ascending: false }).limit(1);
  if (error) throw error;
  return data?.[0] ?? null;
}

export async function loanTrackerLoan(supabase: Client, userId: string, id: string, now: Date = new Date()): Promise<z.infer<typeof LoanTrackerLoanOutput>> {
  const me = await requireTrackerAdmin(supabase, userId);
  const loan = await loanFor(supabase, id);
  const today = ugandaToday(now);
  // The payoff and wallet routines are closed to staff sign-ins, so they run with the server's own key, only after the administrator check above.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [installments, payoff, wallet, requests, waivers, collecting] = await Promise.all([
    supabase.from("loan_repayments").select("installment_number, amount_due, amount_paid, due_date, status, penalty_applied").eq("loan_id", id).order("installment_number"),
    supabaseAdmin.rpc("loan_early_payoff_by_id", { p_loan_id: id }),
    supabaseAdmin.rpc("loan_repay_wallet_available", { p_email: loan.employee_email }),
    supabase.from("loan_repayment_requests").select("id, amount, requested_by_name, created_at, expires_at").eq("loan_id", id).eq("status", "pending").gt("expires_at", now.toISOString()).order("created_at", { ascending: false }).limit(1),
    supabase.from("loan_penalty_waivers").select("amount, reason, waived_by_name, created_at").eq("loan_id", id).order("created_at", { ascending: false }).limit(20),
    loan.status === "active" ? recentCollection(id, now) : null,
  ]);
  for (const result of [installments, payoff, requests, waivers]) if (result.error) throw result.error;
  const waiting = requests.data?.[0] ?? null;
  const open = loan.status === "active";
  return {
    id: loan.id,
    borrower: loan.employee_name?.trim() || "Borrower",
    phone: loan.employee_phone?.trim() ?? "",
    type: loan.loan_type ?? "quick",
    loanAmount: num(loan.loan_amount),
    totalRepayable: num(loan.total_repayable),
    paid: num(loan.paid_amount),
    owed: num(loan.remaining_balance),
    payoff: open ? num(payoff.data) : 0,
    penalty: num(loan.penalty_amount),
    waivable: open ? Math.max(0, Math.floor(Math.min(Number(loan.penalty_amount) || 0, Number(loan.remaining_balance) || 0))) : 0,
    walletAvailable: wallet.error ? 0 : num(wallet.data),
    ownLoan: loan.employee_email.trim().toLowerCase() === me.email,
    canWaive: me.canWaive,
    startDate: loan.start_date,
    installments: (installments.data ?? []).map((row) => {
      const facts = asInstallment(row);
      return { number: row.installment_number, dueDate: row.due_date, amount: num(row.amount_due), paid: num(row.amount_paid), status: (row.status ?? "pending").toLowerCase(), penalty: num(row.penalty_applied), overdue: installmentOverdue(facts, today) };
    }),
    request: waiting ? { id: waiting.id, amount: num(waiting.amount), by: waiting.requested_by_name, at: stamp(waiting.created_at), expiresAt: stamp(waiting.expires_at) } : null,
    collecting: collecting ? { amount: num(collecting.amount), phone: collecting.phone, at: stamp(collecting.created_at) } : null,
    waivers: (waivers.data ?? []).map((row) => ({ amount: num(row.amount), reason: row.reason, by: row.waived_by_name, at: stamp(row.created_at) })),
  };
}

/** Asks the borrower to approve a repayment from their wallet. Nothing moves until they approve on their own phone. */
export async function requestWalletRepayment(supabase: Client, userId: string, entry: { loanId: string; amount: number }): Promise<z.infer<typeof LoanActionOutput>> {
  await requireTrackerAdmin(supabase, userId);
  const { data, error } = await supabase.rpc("request_loan_wallet_repayment", { p_loan_id: entry.loanId, p_amount: entry.amount });
  if (error) throw error;
  const result = answer(data);
  if (result["ok"] !== true) return { ok: false, message: typeof result["message"] === "string" ? result["message"] : "The request could not be sent. Try again." };
  return { ok: true, message: "Sent for approval. The money is taken only when they approve on their phone." };
}

/** Waives a penalty still owed on a loan. The database refuses anyone but the Super Admin and writes down who, how much and why. */
export async function waivePenalty(supabase: Client, userId: string, entry: { loanId: string; amount: number; reason: string }): Promise<z.infer<typeof LoanActionOutput>> {
  const me = await requireTrackerAdmin(supabase, userId);
  if (!me.canWaive) return { ok: false, message: "Only the Super Admin can waive a penalty." };
  const { data, error } = await supabase.rpc("waive_loan_penalty", { p_loan_id: entry.loanId, p_amount: entry.amount, p_reason: entry.reason });
  if (error) throw error;
  const result = answer(data);
  if (result["ok"] !== true) return { ok: false, message: typeof result["message"] === "string" ? result["message"] : "The penalty could not be waived. Try again." };
  return { ok: true, message: result["closed"] === true ? "Penalty waived. Nothing more is owed, so the loan is closed." : "Penalty waived." };
}

/**
 * Sends a mobile-money payment prompt to the borrower's phone for a loan repayment. The person pays only by entering
 * their own PIN; the existing collection service takes the payment off the loan when it is confirmed. One prompt at a
 * time per loan, and an unclear answer is never followed by a second prompt.
 */
export async function collectByPhone(supabase: Client, userId: string, entry: { loanId: string; amount: number; phone?: string | undefined }, now: Date = new Date()): Promise<z.infer<typeof LoanActionOutput>> {
  const me = await requireTrackerAdmin(supabase, userId);
  const loan = await loanFor(supabase, entry.loanId);
  if (loan.status !== "active") return { ok: false, message: "This loan is not open for repayment." };
  if (loan.employee_email.trim().toLowerCase() === me.email) return { ok: false, message: "You cannot collect on your own loan here. Repay it from your vault." };

  // Closed to staff sign-ins: asked with the server's own key, after the administrator check above.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const payoff = await supabaseAdmin.rpc("loan_early_payoff_by_id", { p_loan_id: loan.id });
  if (payoff.error) throw payoff.error;
  const problem = repaymentAmountProblem(entry.amount, num(payoff.data));
  if (problem) return { ok: false, message: problem };

  const typed = entry.phone?.trim();
  const phone = ugandaMobile(typed || loan.employee_phone);
  if (!phone) return { ok: false, message: typed ? "Enter a mobile money number, such as 0772 123456." : "This person has no mobile money number saved. Enter the number to collect from." };

  const { data: borrower, error: borrowerError } = await supabase.from("employees").select("auth_user_id").ilike("email", loan.employee_email.trim()).not("auth_user_id", "is", null).limit(1);
  if (borrowerError) throw borrowerError;
  const owner = borrower?.[0]?.auth_user_id;
  if (!owner) return { ok: false, message: "This person has no account to record the payment against." };

  const earlier = await recentCollection(loan.id, now);
  if (earlier) return { ok: false, message: "A payment request was sent for this loan a few minutes ago. Wait for it to be paid or to lapse before sending another." };

  // The saved request is the borrower's, marked with who started it, which is what lets the collection service accept it from this administrator.
  const reference = `LOANREPAY-${loan.id.slice(0, 8)}-${now.getTime()}`;
  const saved = await supabaseAdmin.from("mobile_money_transactions").insert({
    user_id: owner,
    transaction_ref: reference,
    transaction_type: "loan_repayment",
    amount: entry.amount,
    phone,
    status: "pending",
    provider: "gosentepay",
    withdrawal_id: loan.id,
    provider_response: { initiated_by: userId, initiated_by_name: me.name, source: "loan_tracker" },
  });
  if (saved.error) throw saved.error;

  const { data, error } = await supabase.functions.invoke("gosentepay-deposit", { body: { phone, amount: entry.amount, email: loan.employee_email, ref: reference } });
  const reply = (data ?? null) as { status?: string; code?: number; message?: string; error?: string } | null;
  if (!error && (reply?.status === "success" || reply?.code === 200)) return { ok: true, message: "Payment request sent to their phone. The loan is updated when they enter their mobile money PIN." };

  // The service's own refusal says why; anything else leaves the outcome unknown, so it is not called a failure and no second prompt is sent.
  let reason = reply?.message || reply?.error || null;
  const response = (error as { context?: unknown } | null)?.context;
  if (!reason && response instanceof Response) {
    const body = (await response.json().catch(() => null)) as { message?: string; error?: string; status?: string } | null;
    reason = body?.status === "unknown" ? null : body?.message || body?.error || null;
  }
  if (!reason) {
    console.error("Loan collection prompt outcome unknown:", error?.message);
    return { ok: true, message: "We could not tell whether the payment request reached their phone. If a prompt appears they can approve it. Do not send another yet." };
  }
  await supabaseAdmin.from("mobile_money_transactions").update({ status: "failed" }).eq("transaction_ref", reference).eq("status", "pending");
  return { ok: false, message: "The payment request could not be sent. Try again shortly." };
}

// ---- The borrower's side ----

/** Wallet repayments an administrator asked the caller to approve, still open. */
export async function myRepaymentRequests(supabase: Client, userId: string, now: Date = new Date()): Promise<z.infer<typeof MyRepaymentRequestsOutput>> {
  await requireActiveStaff(supabase, userId);
  const { data, error } = await supabase.from("loan_repayment_requests").select("id, loan_id, amount, requested_by_name, created_at, expires_at").eq("borrower_user_id", userId).eq("status", "pending").gt("expires_at", now.toISOString()).order("created_at", { ascending: false }).limit(10);
  if (error) throw error;
  const requests = await Promise.all(
    (data ?? []).map(async (row) => {
      // The borrower's own quote: what is owed today and what their wallet can pay.
      const quote = answer((await supabase.rpc("loan_wallet_repayment_quote", { p_loan_id: row.loan_id })).data);
      if (quote["ok"] !== true) return null;
      const payoff = num(quote["payoff"]);
      if (payoff <= 0) return null;
      return { id: row.id, amount: Math.min(num(row.amount), payoff), by: row.requested_by_name, at: stamp(row.created_at), expiresAt: stamp(row.expires_at), owed: payoff, walletAvailable: num(quote["wallet_available"]) };
    }),
  );
  return { requests: requests.filter((request): request is NonNullable<typeof request> => request !== null) };
}

/** The borrower approves or declines. Approving pays through the existing wallet repayment, in one step, in the database. */
export async function decideRepaymentRequest(supabase: Client, userId: string, entry: { id: string; approve: boolean; seenAmount: number }): Promise<z.infer<typeof DecideRepaymentRequestOutput>> {
  await requireActiveStaff(supabase, userId);
  // Approving takes wallet money, so it needs the open vault like every other wallet payment on the phone; declining does not.
  if (entry.approve) {
    const { requireOpenVault } = await import("./vault-money.server");
    const shut = await requireOpenVault(supabase).then(() => false, () => true);
    if (shut) return { ok: false, message: "Open your vault with your PIN, then approve.", amount: null, remaining: null, needsVault: true };
  }
  const { data, error } = await supabase.rpc("decide_loan_repayment_request", { p_id: entry.id, p_approve: entry.approve, p_seen_amount: entry.seenAmount });
  if (error) throw error;
  const result = answer(data);
  const amount = typeof result["amount"] === "number" ? num(result["amount"]) : null;
  if (result["ok"] !== true) return { ok: false, message: typeof result["message"] === "string" ? result["message"] : "That could not be saved. Try again.", amount, remaining: null };
  if (result["status"] === "declined") return { ok: true, message: "Declined. Nothing was taken from your wallet.", amount: null, remaining: null };
  const remaining = typeof result["new_remaining_balance"] === "number" ? num(result["new_remaining_balance"]) : null;
  return { ok: true, message: result["is_fully_paid"] === true ? "Paid. Your loan is now fully repaid." : "Paid from your wallet.", amount, remaining };
}
