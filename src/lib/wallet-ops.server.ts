// Administrators' wallet operations for the phone: credit, debit, transfer or withdraw from a staff wallet.
// Every operation is created, approved and run by the website's own admin-wallet-operation service, asked as the
// signed-in administrator, so its checks, payouts, refunds and notices stay the single rule set. Nothing here
// writes a wallet, and an answer that never arrives is never reported as a failure.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { CreateWalletOpInput, DecideWalletOpInput, WalletOpResult, WalletOpsOutput } from "./api-schemas/wallet-ops";
import { requireActiveStaff } from "./staff-home.server";
import { canRunNow, readWalletOpAnswer, walletOpProblem, walletOpRefusal, walletOpRights } from "./walletOps";

type Client = SupabaseClient<Database>;
type Result = z.infer<typeof WalletOpResult>;
const num = (value: unknown) => Math.round(Number(value) || 0);
const REPEAT_MS = 2 * 60 * 1000;
const OP_COLUMNS =
  "id, operation_type, target_name, target_email, amount, service_fee, reason, destination_name, destination_email, destination_phone, payout_provider, status, initiated_by, initiated_by_name, confirmation_method, rejected_reason, execution_error, created_at";

async function requireWalletAdmin(supabase: Client, userId: string) {
  const me = await requireActiveStaff(supabase, userId);
  if (me.role !== "Administrator" && me.role !== "Super Admin") throw apiError(403, "Wallet operations are open to administrators only.");
  return { ...me, canNow: canRunNow(me.role, me.email) };
}

const result = (answer: { state: string; message: string }): Result => ({ ok: answer.state !== "refused", ...answer });
const refused = (message: string): Result => ({ ok: false, state: "refused", message });

/** Asks the service as the signed-in administrator. A call that fails to answer comes back as null, which reads as unknown. */
async function ask(supabase: Client, body: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke("admin-wallet-operation", { body });
  if (error) {
    console.error("Wallet operation service gave no answer:", error.message);
    return null;
  }
  return data;
}

export async function walletOpsDesk(supabase: Client, userId: string): Promise<z.infer<typeof WalletOpsOutput>> {
  const me = await requireWalletAdmin(supabase, userId);
  const [staff, ops] = await Promise.all([
    supabase.from("employees").select("id, name, email, phone, wallet_account_number").eq("status", "Active").order("name").limit(1000),
    supabase.from("admin_wallet_operations").select(OP_COLUMNS).order("created_at", { ascending: false }).limit(60),
  ]);
  if (staff.error) throw staff.error;
  if (ops.error) throw ops.error;
  const rows = (ops.data ?? []).map((row) => {
    const rights = walletOpRights({ status: row.status, confirm: row.confirmation_method, mine: row.initiated_by === userId }, me.canNow);
    const failedTry = row.status === "pending" && row.execution_error;
    return {
      id: row.id,
      kind: row.operation_type,
      person: row.target_name?.trim() || row.target_email,
      amount: num(row.amount),
      fee: num(row.service_fee),
      reason: row.reason,
      to: row.operation_type === "transfer" ? row.destination_name?.trim() || row.destination_email : row.operation_type === "withdraw" ? (row.payout_provider === "cash" ? "Cash" : row.destination_phone) : null,
      status: row.status,
      by: row.initiated_by_name?.trim() || "Administrator",
      at: new Date(row.created_at).toISOString(),
      canApprove: rights.approve,
      canEnterCode: rights.code,
      canReject: rights.reject,
      note:
        row.status === "rejected"
          ? row.rejected_reason?.trim() || null
          : row.status === "uncertain"
            ? "The payout's result is not known yet. Do not send it again."
            : failedTry
              ? `The last try did not go through. ${walletOpRefusal(row.execution_error)}`
              : null,
    };
  });
  const open = (status: string) => status === "pending" || status === "awaiting_finance" || status === "uncertain";
  return {
    canRunNow: me.canNow,
    staff: (staff.data ?? []).filter((row) => !!row.email).map((row) => ({ id: row.id, name: row.name || "Unnamed", walletAccount: row.wallet_account_number ?? null, phone: row.phone?.trim() || null, me: row.email.trim().toLowerCase() === me.email })),
    waiting: rows.filter((row) => open(row.status)),
    recent: rows.filter((row) => !open(row.status)).slice(0, 25),
  };
}

async function person(supabase: Client, id: string) {
  const { data, error } = await supabase.from("employees").select("id, name, email, phone, status").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createWalletOp(supabase: Client, userId: string, entry: z.infer<typeof CreateWalletOpInput>, now: Date = new Date()): Promise<Result> {
  const me = await requireWalletAdmin(supabase, userId);
  const [owner, receiver] = await Promise.all([person(supabase, entry.staffId), entry.kind === "transfer" && entry.toStaffId ? person(supabase, entry.toStaffId) : null]);
  if (!owner || owner.status !== "Active") return refused("This person is not an active member of staff.");
  if (entry.kind === "transfer" && entry.toStaffId && (!receiver || receiver.status !== "Active")) return refused("The person receiving the money is not an active member of staff.");
  const problem = walletOpProblem({ kind: entry.kind, amount: entry.amount, reason: entry.reason, confirm: entry.confirm, staffEmail: owner.email, staffPhone: owner.phone, toEmail: receiver?.email ?? null, myEmail: me.email, canNow: me.canNow });
  if (problem) return refused(problem);

  // The same operation sent twice in a row is one operation.
  const earlier = await supabase
    .from("admin_wallet_operations")
    .select("id, status")
    .eq("initiated_by", userId)
    .eq("target_email", owner.email)
    .eq("operation_type", entry.kind)
    .eq("amount", entry.amount)
    .gte("created_at", new Date(now.getTime() - REPEAT_MS).toISOString())
    .not("status", "in", "(rejected,cancelled)")
    .limit(1);
  if (earlier.error) throw earlier.error;
  if (earlier.data?.[0]) return { ok: true, state: "waiting", message: "This was already sent a moment ago. Find it in the list instead of sending it again." };

  const created = await ask(supabase, {
    action: "create",
    operation_type: entry.kind,
    target_email: owner.email,
    amount: entry.amount,
    reason: entry.reason,
    ...(entry.kind === "transfer" ? { destination_email: receiver?.email } : {}),
    ...(entry.kind === "withdraw" ? { payout_provider: entry.payout === "cash" ? "cash" : "gosentepay" } : {}),
    allow_overdraft: entry.kind !== "credit" && entry.allowOverdraft === true,
    confirmation_method: entry.confirm === "now" ? "instant" : entry.confirm === "owner_code" ? "user_otp" : "second_admin",
  });
  const saved = readWalletOpAnswer(created, "create");
  if (entry.confirm !== "now" || saved.state !== "waiting") return result(saved);

  const id = ((created as { operation?: { id?: unknown } } | null)?.operation?.id ?? null) as string | null;
  if (!id) return { ok: true, state: "unknown", message: "It was saved but could not be run from here. Open it in the list to finish it." };
  const ran = readWalletOpAnswer(await ask(supabase, { action: "approve", operation_id: id }), "run");
  // Saved but refused: it stays in the list, where it can be tried again or rejected.
  return result(ran.state === "refused" ? { state: "refused", message: `${ran.message} It is kept in the list, where you can try it again or reject it.` } : ran);
}

export async function decideWalletOp(supabase: Client, userId: string, entry: z.infer<typeof DecideWalletOpInput>): Promise<Result> {
  const me = await requireWalletAdmin(supabase, userId);
  const { data: op, error } = await supabase.from("admin_wallet_operations").select("id, status, confirmation_method, initiated_by").eq("id", entry.id).maybeSingle();
  if (error) throw error;
  if (!op) throw apiError(404, "This operation could not be found.");
  const rights = walletOpRights({ status: op.status, confirm: op.confirmation_method, mine: op.initiated_by === userId }, me.canNow);

  if (entry.decision === "reject") {
    if (!rights.reject) return refused("This operation can no longer be rejected.");
    const reason = entry.reason?.trim() ?? "";
    if (reason.length < 3) return refused("Write the reason for rejecting it.");
    return result(readWalletOpAnswer(await ask(supabase, { action: "reject", operation_id: op.id, rejected_reason: reason }), "reject"));
  }
  if (entry.decision === "code") {
    if (!rights.code) return refused("This operation is not waiting for a code.");
    const code = entry.code?.trim() ?? "";
    if (!/^\d{4,8}$/.test(code)) return refused("Enter the code that was texted to the wallet owner.");
    return result(readWalletOpAnswer(await ask(supabase, { action: "confirm_otp", operation_id: op.id, otp_code: code }), "code"));
  }
  if (!rights.approve) return refused(op.initiated_by === userId ? "You started this one, so another administrator has to approve it." : "This operation is not waiting for an approval.");
  return result(readWalletOpAnswer(await ask(supabase, { action: "approve", operation_id: op.id }), "approve"));
}
