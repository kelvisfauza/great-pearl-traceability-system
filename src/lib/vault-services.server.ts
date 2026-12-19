// Sending money, salary advances, overdraft and the caller's own loans from the phone, inside the open vault.
// Every step runs as the signed-in caller through what the website uses: the saved transfer routine, the
// approval request the website's advance form saves, the advance repayment routine and the overdraft
// service. The phone decides nothing about money itself; it repeats the website's checks before calling them.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type {
  AdvanceDeskOutput,
  MyLoansOutput,
  OverdraftDeskOutput,
  SendDeskOutput,
  SendMoneyOutput,
  SendRecipientsOutput,
  ServiceSavedOutput,
} from "./api-schemas/vault-services";
import { installmentSummary, loanIsOpen, loanKindLabel, loanStateLabel } from "./loanView";
import type { InstallmentRow } from "./loanView";
import { ADVANCE_FEE_RATE, ADVANCE_MAXIMUM, advanceFee, advanceRepayProblem, advanceRequestProblem } from "./salaryAdvance";
import { PAUSED_SEND_CAP, SEND_MINIMUM, sendQuote, sendableOverdraft, sendableOwn } from "./sendMoney";
import type { SendPosition } from "./sendMoney";
import { kampalaDay } from "./storeDeliveries";
import { withdrawalPause } from "./walletMoney";
import { walletWithdrawalRestriction } from "./walletWithdrawalGuard";

type Client = SupabaseClient<Database>;
// Settings, wallet routines and the overdraft tables are not in the generated types; they are read through the same client.
type Loose = SupabaseClient;
const loose = (supabase: Client) => supabase as unknown as Loose;

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;
const num = (value: unknown) => Number(value) || 0;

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

async function walletId(supabase: Client, me: Me): Promise<string> {
  const unified = await loose(supabase).rpc("get_unified_user_id", { input_email: me.email });
  if (unified.error) throw unified.error;
  if (typeof unified.data !== "string" || !unified.data) throw new Error("The caller's wallet could not be identified.");
  return unified.data;
}

async function walletBalance(supabase: Client, wallet: string): Promise<number> {
  const balance = await loose(supabase).rpc("get_effective_wallet_balance", { p_user_id: wallet });
  if (balance.error) throw balance.error;
  return num(balance.data);
}

// ---------------------------------------------------------------- Send money

async function sendPosition(supabase: Client, me: Me): Promise<{ position: SendPosition; wallet: string }> {
  const db = loose(supabase);
  const wallet = await walletId(supabase, me);
  const [balance, pending, loan, backstop, overdraft, rules] = await Promise.all([
    walletBalance(supabase, wallet),
    db.rpc("get_pending_wallet_commitments", { p_user_id: wallet, p_user_email: me.email }),
    db.rpc("has_active_loan_obligation", { p_user_id: wallet }),
    db.rpc("has_overdraft_loan_backstop", { p_user_id: wallet, p_reserve: 10_000 }),
    db.rpc("get_overdraft_spendable", { p_user_id: wallet }),
    db.from("system_settings").select("setting_value").eq("setting_key", "overdraft_usage_rules").maybeSingle(),
  ]);
  if (pending.error) throw pending.error;
  // Overdraft that cannot be read, is frozen, or may not fund transfers is offered as none, never guessed.
  const od = (overdraft.error ? null : overdraft.data) as { overdraft_limit?: unknown; overdraft_outstanding?: unknown; frozen?: unknown; has_overdraft?: unknown } | null;
  const allowed = rules.error ? false : (rules.data?.setting_value as { allow_wallet_transfer?: unknown } | null)?.allow_wallet_transfer !== false;
  const usable = od?.has_overdraft === true && od.frozen !== true && allowed;
  const hasLoan = !loan.error && loan.data === true;
  return {
    wallet,
    position: {
      balance,
      pending: num(pending.data),
      locked: Math.max(0, num(me.wallet_locked_amount)),
      // As the transfer routine does: a backstop that cannot be read counts as none.
      mustKeepReserve: hasLoan && !(!backstop.error && backstop.data === true),
      overdraftLeft: usable ? Math.max(0, num(od?.overdraft_limit) - num(od?.overdraft_outstanding)) : 0,
      overdraftOwed: num(od?.overdraft_outstanding),
    },
  };
}

/** The paused-mode cap that applies to this caller now, or null. Administrators are exempt, as on the website. */
async function pausedCap(supabase: Client, now: Date): Promise<number | null> {
  const db = loose(supabase);
  const control = await db.from("system_settings").select("setting_value").eq("setting_key", "withdrawal_control").maybeSingle();
  if (control.error) throw control.error;
  if (!withdrawalPause(control.data?.setting_value, now)) return null;
  const admin = await db.rpc("is_current_user_admin");
  return !admin.error && admin.data === true ? null : PAUSED_SEND_CAP;
}

export async function sendDesk(supabase: Client, userId: string, amount: number | undefined, now: Date = new Date()): Promise<z.infer<typeof SendDeskOutput>> {
  const me = await ownRecord(supabase, userId);
  const [{ position }, cap] = await Promise.all([sendPosition(supabase, me), pausedCap(supabase, now)]);
  const notes = [
    cap !== null ? `Withdrawals are paused, so transfers to fellow employees are capped at ${money(cap)} for now.` : null,
    position.locked > 0 ? `${money(position.locked)} of your wallet is temporarily locked and cannot be sent.` : null,
  ].filter(Boolean);
  return {
    ownMoney: Math.max(0, Math.min(sendableOwn(position), position.balance - position.pending)),
    overdraft: sendableOverdraft(position),
    minimum: SEND_MINIMUM,
    closed: walletWithdrawalRestriction(me)?.replace("submit withdrawal requests", "send money") ?? null,
    note: notes.length ? notes.join(" ") : null,
    quote: amount === undefined ? null : sendQuote(amount, position, cap),
  };
}

interface Recipient {
  id: string;
  name: string;
  email: string;
  phone: string;
  wallet_account_number: string | null;
}

async function recipients(supabase: Client, me: Me): Promise<Recipient[]> {
  const { data, error } = await loose(supabase).rpc("get_wallet_transfer_recipients");
  if (error) throw error;
  return ((data ?? []) as Recipient[]).filter((row) => row.email.trim().toLowerCase() !== me.email.trim().toLowerCase());
}

/** Fellow employees who can receive money: names and wallet account numbers only, no contact details. */
export async function sendRecipients(supabase: Client, userId: string): Promise<z.infer<typeof SendRecipientsOutput>> {
  const me = await ownRecord(supabase, userId);
  return { recipients: (await recipients(supabase, me)).map((row) => ({ id: row.id, name: row.name, account: row.wallet_account_number ?? "" })) };
}

/**
 * Sends wallet money to a fellow employee through the website's transfer routine, which moves both sides at
 * once and has the final word on balance, locked money, the loan reserve and overdraft. The recipient is
 * looked up from the saved staff list by id, so the phone never names an email or phone number itself.
 */
export async function sendMoney(
  supabase: Client,
  userId: string,
  entry: { recipientId: string; amount: number; reference: string; useOverdraft: boolean },
  now: Date = new Date(),
): Promise<z.infer<typeof SendMoneyOutput>> {
  const me = await ownRecord(supabase, userId);
  const refused = (message: string, quote: z.infer<typeof SendMoneyOutput>["quote"] = null, needsOverdraft = false) => ({ ok: false, message, reference: null, needsOverdraft, quote });
  const closed = walletWithdrawalRestriction(me);
  if (closed) return refused(closed.replace("submit withdrawal requests", "send money"));
  const [{ position, wallet }, cap, staff] = await Promise.all([sendPosition(supabase, me), pausedCap(supabase, now), recipients(supabase, me)]);
  const to = staff.find((row) => row.id === entry.recipientId);
  if (!to) return refused("That person can no longer receive money. Choose someone else.");
  const quote = sendQuote(entry.amount, position, cap);
  if (quote.problem) return refused(quote.problem, quote);
  if (quote.fromOverdraft > 0 && !entry.useOverdraft)
    return refused(`Your wallet does not fully cover this. ${money(quote.fromOverdraft)} would come from your overdraft, with a 2.75% access fee of ${money(quote.fee)}.`, quote, true);

  const db = loose(supabase);
  // A send repeated by a retry is recognised by its reference where the caller's own entries can be read.
  const before = await db.from("ledger_entries").select("id").eq("user_id", wallet).eq("source_category", "INTERNAL_TRANSFER").eq("metadata->>reference", entry.reference).limit(1);
  if (!before.error && (before.data ?? []).length > 0)
    return { ok: true, message: `${money(entry.amount)} was already sent to ${to.name}. It was not sent twice.`, reference: entry.reference, needsOverdraft: false, quote: null };

  const { data, error } = await db.rpc("transfer_wallet_funds_secure", {
    p_receiver_email: to.email,
    p_amount: entry.amount,
    p_reference: entry.reference,
    p_use_overdraft: quote.fromOverdraft > 0,
  });
  if (error) throw error;
  const result = (typeof data === "string" ? JSON.parse(data) : data) as Record<string, unknown> | null;
  if (result?.["success"] !== true) return refused(typeof result?.["error"] === "string" ? result["error"] : "The transfer did not go through. Nothing was sent.", quote);

  // The website's confirmations, sent as the caller. A failed notice never undoes a finished transfer.
  const senderName = me.name || me.email;
  const receiverAfter = num(result["receiver_wallet_after"]);
  const senderAfter = num(result["sender_wallet_after"]);
  const sms = (phone: string | null, name: string, message: string) =>
    phone ? supabase.functions.invoke("send-sms", { body: { phone, message, userName: name, messageType: "wallet_transfer" } }) : Promise.resolve(null);
  const email = (recipientEmail: string, direction: "sent" | "received", userName: string, counterpartyName: string, newBalance: number) =>
    supabase.functions.invoke("send-transactional-email", {
      body: {
        templateName: "wallet-transfer",
        recipientEmail,
        data: { direction, userName, counterpartyName, amount: String(entry.amount), newBalance: String(newBalance), reference: entry.reference, transferDate: now.toLocaleDateString("en-UG", { dateStyle: "full", timeZone: "Africa/Kampala" }) },
      },
    });
  const notices = await Promise.allSettled([
    sms(to.phone, to.name, `Dear ${to.name}, you have received ${money(entry.amount)} from ${senderName}. Your wallet balance is now ${money(receiverAfter)}. Ref: ${entry.reference}. - Great Agro Coffee`),
    sms(me.phone, senderName, `Dear ${senderName}, ${money(entry.amount)} has been sent to ${to.name} from your wallet. Your new balance is ${money(senderAfter)}. Ref: ${entry.reference}. - Great Agro Coffee`),
    email(to.email, "received", to.name, senderName, receiverAfter),
    email(me.email, "sent", senderName, to.name, senderAfter),
  ]);
  for (const notice of notices) {
    const failure = notice.status === "rejected" ? String(notice.reason) : (notice.value as { error?: { message?: string } } | null)?.error?.message;
    if (failure) console.error("Transfer notice not sent:", failure);
  }
  const fee = num(result["overdraft_fee"]);
  return {
    ok: true,
    reference: entry.reference,
    needsOverdraft: false,
    quote: null,
    message: `${money(entry.amount)} sent to ${to.name}.${fee > 0 ? ` ${money(num(result["overdraft_used"]))} came from your overdraft, with a fee of ${money(fee)}.` : ""}`,
  };
}

// ---------------------------------------------------------------- Salary advance

const PENDING_STATES = ["Pending Admin", "Pending Finance", "Pending", "pending_admin", "pending_finance"];

async function advanceState(supabase: Client, me: Me) {
  const db = loose(supabase);
  const [active, pending] = await Promise.all([
    db.from("employee_salary_advances").select("id, original_amount, remaining_balance, created_at").eq("employee_email", me.email).eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("approval_requests").select("amount, created_at").eq("type", "Salary Advance").eq("requestedby", me.email).in("status", PENDING_STATES).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (active.error) throw active.error;
  if (pending.error) throw pending.error;
  return {
    active: active.data ? { id: String(active.data.id), original: num(active.data.original_amount), owed: num(active.data.remaining_balance), since: String(active.data.created_at) } : null,
    pending: pending.data ? { amount: num(pending.data.amount), requestedAt: String(pending.data.created_at) } : null,
  };
}

export async function advanceDesk(supabase: Client, userId: string): Promise<z.infer<typeof AdvanceDeskOutput>> {
  const me = await ownRecord(supabase, userId);
  const state = await advanceState(supabase, me);
  const balance = state.active ? await walletBalance(supabase, await walletId(supabase, me)) : 0;
  return { ...state, maximum: ADVANCE_MAXIMUM, feeRate: ADVANCE_FEE_RATE, payable: state.active ? Math.max(0, Math.min(state.active.owed, Math.floor(balance))) : 0 };
}

/** Saves the approval request the website's advance form saves; an administrator's approval pays it into the wallet. */
export async function requestAdvance(supabase: Client, userId: string, entry: { amount: number; reason: string }, now: Date = new Date()): Promise<z.infer<typeof ServiceSavedOutput>> {
  const me = await ownRecord(supabase, userId);
  const state = await advanceState(supabase, me);
  const problem = advanceRequestProblem(entry.amount, entry.reason, { hasActive: state.active !== null, hasPending: state.pending !== null });
  if (problem) return { ok: false, message: problem };
  const name = me.name || me.email;
  const reason = entry.reason.trim();
  const { error } = await loose(supabase).from("approval_requests").insert({
    type: "Salary Advance",
    title: `Salary Advance Request - ${name}`,
    description: `${reason}\n\nMinimum Monthly Payment: UGX ${entry.amount.toLocaleString("en-US")}`,
    amount: entry.amount,
    requestedby: me.email,
    requestedby_name: name,
    requestedby_position: me.position || "Staff",
    department: me.department || "General",
    daterequested: kampalaDay(now),
    priority: "High",
    status: "Pending Admin",
    approval_stage: "pending_admin",
    details: {
      advance_type: "salary_advance",
      employee_email: me.email,
      employee_name: name,
      employee_department: me.department || "General",
      employee_position: me.position || "Staff",
      advance_amount: entry.amount,
      minimum_payment: entry.amount,
      reason,
      source: "phone_app",
    },
  });
  if (error) {
    if (error.code !== "P0001") throw error;
    return { ok: false, message: error.message };
  }
  return {
    ok: true,
    message: `Your request for ${money(entry.amount)} was sent for Admin approval. Once approved it is paid into your wallet, less the 4% access fee of ${money(advanceFee(entry.amount))}, and recovered from your next salary.`,
  };
}

/** Repays part or all of the caller's advance from the wallet's own money through the website's repayment routine. */
export async function repayAdvance(supabase: Client, userId: string, entry: { advanceId: string; amount: number }): Promise<z.infer<typeof ServiceSavedOutput>> {
  const me = await ownRecord(supabase, userId);
  const state = await advanceState(supabase, me);
  if (!state.active || state.active.id !== entry.advanceId) return { ok: false, message: "This advance is no longer active. Nothing was taken from your wallet." };
  const balance = await walletBalance(supabase, await walletId(supabase, me));
  const problem = advanceRepayProblem(entry.amount, state.active.owed, Math.floor(balance));
  if (problem) return { ok: false, message: problem };
  const { data, error } = await loose(supabase).rpc("repay_salary_advance_from_wallet", { p_advance_id: entry.advanceId, p_amount: entry.amount, p_use_overdraft: false });
  if (error) {
    if (error.code !== "P0001") throw error;
    return { ok: false, message: `${error.message}. Nothing was taken from your wallet.` };
  }
  const result = (data ?? {}) as { cleared?: unknown; new_remaining?: unknown };
  return {
    ok: true,
    message: result.cleared === true ? `${money(entry.amount)} paid from your wallet. Your salary advance is fully repaid.` : `${money(entry.amount)} paid from your wallet. You still owe ${money(num(result.new_remaining))}.`,
  };
}

// ---------------------------------------------------------------- Overdraft

export async function overdraftDesk(supabase: Client, userId: string): Promise<z.infer<typeof OverdraftDeskOutput>> {
  const me = await ownRecord(supabase, userId);
  const db = loose(supabase);
  const [offered, account] = await Promise.all([
    db.from("overdraft_eligibility").select("period, computed_limit").eq("employee_email", me.email).order("period", { ascending: false }).limit(1),
    db.rpc("get_overdraft_account", { user_email: me.email }),
  ]);
  if (offered.error) throw offered.error;
  if (account.error) throw account.error;
  const offer = (offered.data ?? [])[0];
  const row = ((account.data ?? []) as Record<string, unknown>[])[0];
  const activity = row ? await db.from("overdraft_transactions").select("id, transaction_type, amount, balance_after, created_at").eq("account_id", String(row["id"])).order("created_at", { ascending: false }).limit(30) : null;
  if (activity?.error) throw activity.error;
  return {
    offered: offer ? { period: String(offer.period), limit: num(offer.computed_limit) } : null,
    account: row
      ? { limit: num(row["approved_limit"]), owed: num(row["outstanding_balance"]), available: num(row["available_overdraft"]), frozen: row["frozen"] === true, daysOwing: num(row["days_negative"]), charges: num(row["total_interest"]) }
      : null,
    activity: (activity?.data ?? []).map((entry) => ({ id: String(entry.id), kind: String(entry.transaction_type), amount: num(entry.amount), owedAfter: num(entry.balance_after), at: String(entry.created_at) })),
  };
}

/** Turns the caller's own overdraft on, or closes it once nothing is owed, through the website's overdraft service. */
export async function changeOverdraft(supabase: Client, userId: string, action: "activate" | "close"): Promise<z.infer<typeof ServiceSavedOutput>> {
  const me = await ownRecord(supabase, userId);
  if (action === "close") {
    const desk = await overdraftDesk(supabase, userId);
    if (!desk.account) return { ok: false, message: "You have no overdraft to close." };
    if (desk.account.owed > 0) return { ok: false, message: `You still owe ${money(desk.account.owed)} on your overdraft. Clear it before closing.` };
  }
  const { data, error } = await supabase.functions.invoke("overdraft-activate", { body: { user_email: me.email, action: action === "close" ? "deactivate" : "activate" } });
  const answer = (error ? null : data) as { ok?: boolean; error?: string; limit?: unknown } | null;
  if (error) console.error("Overdraft change not confirmed:", error.message);
  if (answer?.ok !== true) return { ok: false, message: answer?.error || "We could not tell whether that went through. Open Overdraft again to see where it stands." };
  return { ok: true, message: action === "close" ? "Your overdraft is closed." : `Your overdraft is on. Limit: ${money(num(answer.limit))}. It is used only when your wallet runs short.` };
}

// ---------------------------------------------------------------- Loans (view only)

export async function myLoans(supabase: Client, userId: string, website: string, now: Date = new Date()): Promise<z.infer<typeof MyLoansOutput>> {
  const me = await ownRecord(supabase, userId);
  const db = loose(supabase);
  const columns = "id, employee_email, employee_name, loan_amount, total_repayable, paid_amount, remaining_balance, status, loan_type, is_topup, guarantor_name, created_at";
  const [mine, guaranteed] = await Promise.all([
    db.from("loans").select(columns).eq("employee_email", me.email).order("created_at", { ascending: false }).limit(50),
    db.from("loans").select(columns).or(`guarantor_email.eq."${me.email}",guarantor2_email.eq."${me.email}"`).in("status", ["pending_guarantor", "pending_admin", "active"]).order("created_at", { ascending: false }).limit(50),
  ]);
  if (mine.error) throw mine.error;
  if (guaranteed.error) throw guaranteed.error;
  const rows = mine.data ?? [];
  const openIds = rows.filter((row) => loanIsOpen(String(row.status))).map((row) => String(row.id));
  const schedule = openIds.length
    ? await db.from("loan_repayments").select("loan_id, installment_number, due_date, amount_due, amount_paid, status").in("loan_id", openIds).order("due_date", { ascending: true })
    : null;
  if (schedule?.error) throw schedule.error;
  const today = kampalaDay(now);
  return {
    website,
    loans: rows.map((row) => {
      const installments = ((schedule?.data ?? []) as (InstallmentRow & { loan_id: string; installment_number: number })[]).filter((entry) => entry.loan_id === row.id);
      return {
        id: String(row.id),
        kind: loanKindLabel(row.loan_type as string | null, row.is_topup === true),
        amount: num(row.loan_amount),
        totalRepayable: num(row.total_repayable),
        paid: num(row.paid_amount),
        remaining: num(row.remaining_balance),
        state: String(row.status),
        stateLabel: loanStateLabel(String(row.status)),
        open: loanIsOpen(String(row.status)),
        requestedAt: String(row.created_at),
        guarantor: (row.guarantor_name as string | null)?.trim() || null,
        ...installmentSummary(installments, today),
        installments: installments.map((entry) => ({ number: num(entry.installment_number), due: entry.due_date, amountDue: num(entry.amount_due), amountPaid: num(entry.amount_paid), state: entry.status ?? "pending" })),
      };
    }),
    guaranteeing: (guaranteed.data ?? []).map((row) => ({ id: String(row.id), borrower: String(row.employee_name ?? ""), amount: num(row.loan_amount), remaining: num(row.remaining_balance), stateLabel: loanStateLabel(String(row.status)) })),
  };
}
