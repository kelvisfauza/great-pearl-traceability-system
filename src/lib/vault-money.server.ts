// Withdrawals and deposits for the caller's own wallet from the phone. Every step runs as the signed-in caller
// through what the website's Withdraw and Deposit forms use: the withdrawal code service, the approval request
// the website saves (so the database's own freeze, pause, balance and funding checks and the automatic review
// apply), and the mobile-money deposit services. The phone offers mobile money only; cash and bank requests
// stay on the website.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type {
  DepositCheckOutput,
  DepositOutput,
  WithdrawalCodeOutput,
  WithdrawalDeskOutput,
  WithdrawalRequestOutput,
} from "./api-schemas/vault-money";
import { vaultStatus } from "./vault.server";
import {
  WITHDRAWAL_MINIMUM,
  depositNumber,
  depositProblem,
  isKampalaSunday,
  mobileMoneyNumber,
  withdrawalPause,
  withdrawalQuote,
  withdrawalRoom,
} from "./walletMoney";
import type { WithdrawalLimits, WithdrawalQuote } from "./walletMoney";
import { walletWithdrawalRestriction } from "./walletWithdrawalGuard";
import { withdrawalHighValueFlag } from "./withdrawalApprovalRules";
import { kampalaDay } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
// Settings and a few wallet routines are not in the generated types; they are read through the same client.
type Loose = SupabaseClient;
const loose = (supabase: Client) => supabase as unknown as Loose;

type Desk = z.infer<typeof WithdrawalDeskOutput>;
type CodeSent = z.infer<typeof WithdrawalCodeOutput>;
type Requested = z.infer<typeof WithdrawalRequestOutput>;
type Deposit = z.infer<typeof DepositOutput>;
type DepositCheck = z.infer<typeof DepositCheckOutput>;

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;

/** Money screens answer only while the server itself has seen the vault PIN recently. */
export async function requireOpenVault(supabase: Client) {
  if (!(await vaultStatus(supabase)).serverUnlocked) throw apiError(403, "Open your vault with your PIN first.");
}

interface Me {
  id: string;
  name: string | null;
  email: string;
  department: string | null;
  position: string | null;
  phone: string | null;
  wallet_frozen: boolean | null;
  wallet_frozen_reason: string | null;
  wallet_locked_amount: number | null;
}

async function ownRecord(supabase: Client, userId: string): Promise<Me> {
  const { data, error } = await loose(supabase)
    .from("employees")
    .select("id, name, email, department, position, phone, wallet_frozen, wallet_frozen_reason, wallet_locked_amount")
    .eq("auth_user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(403, "This account cannot use the app.");
  return data as Me;
}

/** Why no withdrawal can be requested now, as the website's form decides it. */
async function closedReason(supabase: Client, me: Me, now: Date): Promise<string | null> {
  const [control, sunday] = await Promise.all([
    loose(supabase).from("system_settings").select("setting_value").eq("setting_key", "withdrawal_control").maybeSingle(),
    isKampalaSunday(now) ? loose(supabase).rpc("get_sunday_withdrawals_enabled") : Promise.resolve({ data: true, error: null }),
  ]);
  if (control.error) throw control.error;
  const paused = withdrawalPause(control.data?.setting_value, now);
  if (paused) return paused;
  // As on the website, a Sunday setting that cannot be read leaves withdrawals open; the saved request is still checked.
  if (!sunday.error && sunday.data === false) return "Withdrawals are closed on Sundays. Please try again on Monday.";
  return walletWithdrawalRestriction(me);
}

async function room(supabase: Client, me: Me): Promise<number> {
  const db = loose(supabase);
  const unified = await db.rpc("get_unified_user_id", { input_email: me.email });
  if (unified.error) throw unified.error;
  const walletId = typeof unified.data === "string" && unified.data ? unified.data : null;
  if (!walletId) throw new Error("The caller's wallet could not be identified.");
  const [balance, pending, loan] = await Promise.all([
    db.rpc("get_effective_wallet_balance", { p_user_id: walletId }),
    db.rpc("get_pending_wallet_commitments", { p_user_id: walletId, p_user_email: me.email }),
    db.rpc("has_active_loan_obligation", { p_user_id: walletId }),
  ]);
  if (balance.error) throw balance.error;
  if (pending.error) throw pending.error;
  const walletBalance = Number(balance.data) || 0;
  // Overdraft that cannot be read is offered as none, never guessed.
  let overdraft = 0;
  if (walletBalance >= 0) {
    const spendable = await db.rpc("get_overdraft_spendable", { p_user_id: walletId });
    overdraft = spendable.error ? 0 : Number((spendable.data as { overdraft_available?: unknown } | null)?.overdraft_available) || 0;
  }
  const locked = Math.max(0, Number(me.wallet_locked_amount) || 0);
  let usedAgainstLock: number | null = null;
  if (locked > 0 && overdraft > 0) {
    const used = await db.rpc("my_overdraft_used_against_lock");
    usedAgainstLock = used.error ? null : Math.max(0, Number(used.data) || 0);
  }
  return withdrawalRoom({
    balance: walletBalance,
    pending: Number(pending.data) || 0,
    hasLoan: !loan.error && loan.data === true,
    overdraft,
    locked,
    usedAgainstLock,
  });
}

async function limitsAndUse(supabase: Client, userId: string, now: Date): Promise<{ limits: WithdrawalLimits; usedToday: number }> {
  const db = loose(supabase);
  const setting = await db.from("system_settings").select("setting_value").eq("setting_key", "withdrawal_limits").maybeSingle();
  if (setting.error) throw setting.error;
  const value = (setting.data?.setting_value ?? {}) as { per_transaction?: unknown; daily?: unknown };
  const limits = { perTransaction: Number(value.per_transaction) || null, daily: Number(value.daily) || null };
  if (!limits.daily) return { limits, usedToday: 0 };
  const today = await db
    .from("withdrawal_requests")
    .select("amount, status")
    .eq("user_id", userId)
    .gte("created_at", `${kampalaDay(now)}T00:00:00+03:00`)
    .not("status", "in", "(rejected,failed,cancelled,expired)");
  if (today.error) throw today.error;
  return { limits, usedToday: (today.data ?? []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0) };
}

async function quoteFor(supabase: Client, userId: string, me: Me, amount: number, now: Date): Promise<WithdrawalQuote & { room: number }> {
  const [available, { limits, usedToday }] = await Promise.all([room(supabase, me), limitsAndUse(supabase, userId, now)]);
  return { ...withdrawalQuote(amount, available, limits, usedToday), room: available };
}

export async function withdrawalDesk(supabase: Client, userId: string, amount: number | undefined, now: Date = new Date()): Promise<Desk> {
  const me = await ownRecord(supabase, userId);
  const [closed, available, quote] = await Promise.all([
    closedReason(supabase, me, now),
    room(supabase, me),
    amount === undefined ? Promise.resolve(null) : quoteFor(supabase, userId, me, amount, now),
  ]);
  const locked = Math.max(0, Number(me.wallet_locked_amount) || 0);
  return {
    available,
    minimum: WITHDRAWAL_MINIMUM,
    phone: me.phone?.trim() || null,
    closed,
    lockedNote: locked > 0 ? `${money(locked)} of your wallet is temporarily locked. You can still withdraw the unlocked part.` : null,
    quote: quote && { charge: quote.charge, total: quote.total, problem: quote.problem },
  };
}

/** The checks both steps repeat: still open, a mobile money number, and an amount the wallet can carry. */
async function refusal(
  supabase: Client,
  userId: string,
  me: Me,
  entry: { amount: number; phone: string },
  now: Date,
): Promise<{ problem: string | null; quote: WithdrawalQuote; phone: string }> {
  const [closed, quote] = await Promise.all([closedReason(supabase, me, now), quoteFor(supabase, userId, me, entry.amount, now)]);
  const phone = mobileMoneyNumber(entry.phone);
  return {
    problem: closed ?? quote.problem ?? (phone ? null : "Enter a valid MTN or Airtel mobile money number."),
    quote,
    phone: phone ?? "",
  };
}

/**
 * Sends the code through the existing code service (WhatsApp, then text, then email). Asked again because the
 * first did not arrive, the service sends a new one by text and email together.
 */
export async function sendWithdrawalCode(
  supabase: Client,
  userId: string,
  entry: { amount: number; phone: string; again?: boolean | undefined },
  now: Date = new Date(),
): Promise<CodeSent> {
  const me = await ownRecord(supabase, userId);
  const check = await refusal(supabase, userId, me, entry, now);
  const figures = { charge: check.quote.charge, total: check.quote.total };
  if (check.problem) return { ok: false, message: check.problem, ...figures };
  const { data, error } = await supabase.functions.invoke("withdrawal-request-verification", {
    body: { action: "send_code", amount: entry.amount, method: "MOBILE_MONEY", ...(entry.again ? { channel: "text_email" } : {}) },
  });
  const answer = (error ? null : data) as { success?: boolean; error?: string; message?: string } | null;
  if (error) console.error("Withdrawal code not sent:", error.message);
  if (answer?.success !== true)
    return { ok: false, message: answer?.error || "Could not send the withdrawal code. Please try again.", ...figures };
  return { ok: true, message: answer.message || "Withdrawal code sent.", ...figures };
}

/**
 * Checks the code, then saves the same approval request the website saves. The database decides the rest:
 * its own freeze, pause, balance and funding checks run on the save, and its automatic review picks the
 * request up afterwards. Nothing is paid from here.
 */
export async function requestWithdrawal(
  supabase: Client,
  userId: string,
  entry: { amount: number; phone: string; code?: string | undefined; confirmedOnPhone?: boolean | undefined },
  now: Date = new Date(),
): Promise<Requested> {
  const me = await ownRecord(supabase, userId);
  const check = await refusal(supabase, userId, me, entry, now);
  if (check.problem) return { ok: false, message: check.problem, reference: null, codeUsed: false };

  // Confirmed with the fingerprint or face on the person's own phone, inside the vault their PIN opened:
  // no code is sent or spent. Without that, the 5-digit code is checked as before.
  const byPhone = entry.confirmedOnPhone === true && !entry.code;
  if (!byPhone) {
    if (!entry.code) return { ok: false, message: "Enter the 5-digit code we sent you.", reference: null, codeUsed: false };
    const verified = await supabase.functions.invoke("withdrawal-request-verification", {
      body: { action: "verify_code", code: entry.code },
    });
    const answer = (verified.error ? null : verified.data) as { success?: boolean; error?: string } | null;
    if (verified.error) console.error("Withdrawal code not checked:", verified.error.message);
    if (answer?.success !== true)
      return {
        ok: false,
        message: answer?.error || "The withdrawal code could not be checked. Please try again.",
        reference: null,
        codeUsed: false,
      };
  }

  const name = me.name || me.email;
  const day = now.toISOString().slice(0, 10);
  const reference = `WR-${day}-${String(now.getTime()).slice(-4)}`;
  const { error } = await supabase.from("approval_requests").insert({
    department: me.department || "General",
    type: "Withdrawal Request",
    title: `Withdrawal Request - ${name}`,
    description: `Withdrawal via MOBILE_MONEY - Ref: ${reference}`,
    amount: entry.amount,
    requestedby: me.email,
    daterequested: day,
    priority: entry.amount > 100_000 ? "High" : "Medium",
    status: "Pending Admin",
    approval_stage: "pending_admin",
    finance_approved: false,
    admin_approved: false,
    requestedby_name: name,
    requestedby_position: me.position || "Staff",
    disbursement_method: "mobile_money",
    disbursement_phone: check.phone,
    disbursement_bank_name: null,
    disbursement_account_number: null,
    disbursement_account_name: null,
    requires_three_approvals: withdrawalHighValueFlag(entry.amount),
    details: {
      request_type: "withdrawal",
      payment_channel: "MOBILE_MONEY",
      user_id: userId,
      employee_id: me.id,
      employee_email: me.email,
      ref: reference,
      source: "phone_app",
      confirmed_with: byPhone ? "phone_fingerprint_or_face" : "code",
    },
  });
  if (error) {
    // The database's own refusals (frozen wallet, paused, balance, waiting for funding) arrive in its words.
    if (error.code !== "P0001") throw error;
    return { ok: false, message: byPhone ? error.message : `${error.message} Your code has been used, so ask for a new one to try again.`, reference: null, codeUsed: !byPhone };
  }
  return {
    ok: true,
    reference,
    codeUsed: !byPhone,
    message:
      entry.amount <= 500_000
        ? `Reference ${reference}. Your request for ${money(entry.amount)} will be processed as soon as possible.`
        : `Reference ${reference}. Your request for ${money(entry.amount)} has been sent for Admin approval.`,
  };
}

/** Starts a mobile-money deposit: saves the pending record the website saves, then asks for the payment prompt. */
export async function startDeposit(
  supabase: Client,
  userId: string,
  email: string,
  entry: { amount: number; phone: string },
  now: Date = new Date(),
): Promise<Deposit> {
  const problem = depositProblem(entry.amount, entry.phone);
  const phone = depositNumber(entry.phone);
  if (problem || !phone) return { ok: false, message: problem ?? "Enter a valid MTN or Airtel Uganda number.", reference: null };

  const reference = `DEP-${now.getTime()}-${crypto.randomUUID().replace(/-/g, "").slice(0, 6)}`;
  const saved = await supabase.from("mobile_money_transactions").insert({
    user_id: userId,
    transaction_ref: reference,
    phone,
    amount: entry.amount,
    transaction_type: "deposit",
    status: "pending",
    provider: "yo_payments",
  });
  if (saved.error) throw saved.error;

  const { data, error } = await supabase.functions.invoke("gosentepay-deposit", {
    body: { phone, amount: entry.amount, email, ref: reference },
  });
  const answer = (data ?? null) as { status?: string; code?: number; message?: string; error?: string } | null;
  if (!error && (answer?.status === "success" || answer?.code === 200))
    return { ok: true, reference, message: "Payment request sent. Check your phone and enter your mobile money PIN to confirm." };

  // The service's own refusal says why; anything else leaves the outcome unknown, so it is not called a failure.
  let reason = answer?.message || answer?.error || null;
  const response = (error as { context?: unknown } | null)?.context;
  if (!reason && response instanceof Response) {
    const body = (await response.json().catch(() => null)) as { message?: string; error?: string } | null;
    reason = body?.message || body?.error || null;
  }
  if (!reason) {
    console.error("Deposit prompt outcome unknown:", error?.message);
    return {
      ok: true,
      reference,
      message: "We could not tell whether the payment request reached your phone. If a prompt appears, you can approve it. Do not start another deposit yet.",
    };
  }
  await supabase.from("mobile_money_transactions").update({ status: "failed" }).eq("transaction_ref", reference).eq("user_id", userId);
  return { ok: false, message: reason, reference: null };
}

/** Asks the existing status service about one of the caller's own deposits; it credits the wallet once paid. */
export async function checkDeposit(supabase: Client, reference: string): Promise<DepositCheck> {
  const { data, error } = await supabase.functions.invoke("gosentepay-check-status", { body: { transactionRef: reference } });
  if (error) return { status: "pending" };
  const status = (data as { status?: string } | null)?.status;
  return { status: status === "completed" || status === "failed" ? status : "pending" };
}
