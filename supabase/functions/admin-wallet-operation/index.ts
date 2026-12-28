import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { gosenteWithdraw, isGosenteSuccess, interpretGosenteTxStatus } from "../_shared/gosentepay.ts";
import { yoPayout, normalizePhone } from "../_shared/yo-payments.ts";
import { sixDigitCode } from "../_shared/secure-random.ts";
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

function respond(ok: boolean, payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify({ ok, ...payload }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Tiered withdrawal service fee — mirrors instant-withdrawal.
function computeWithdrawFee(amount: number): number {
  const a = Number(amount) || 0;
  if (a < 500) return 0;
  if (a <= 60_000) return 1_600;
  if (a <= 500_000) return 2_200;
  if (a <= 1_000_000) return 2_500;
  return 2_900;
}

// Overdraft access fee: 2.75% of the portion drawn from OD.
const OD_ACCESS_FEE_BPS = 275;

async function sendSms(
  supabase: any,
  phone: string | null,
  message: string,
  userName?: string,
  authHeader?: string,
  messageType = "admin_wallet_operation",
  recipientEmail?: string | null,
) {
  if (!phone) return;
  try {
    // Caller authorization and saved-target checks precede this server notice.
    const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/send-sms`;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${service}`,
      },
      body: JSON.stringify({
        phone,
        message,
        userName: userName || "User",
        messageType,
        recipientEmail: recipientEmail || undefined,
      }),
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      console.warn("[admin-wallet-op] SMS send non-OK:", res.status, t.slice(0, 200));
    } else {
      await res.text().catch(() => "");
    }
  } catch (e) {
    console.warn("[admin-wallet-op] SMS send failed:", (e as Error).message);
  }
}

function ugx(n: number | null | undefined): string {
  return `UGX ${(Number(n) || 0).toLocaleString()}`;
}

/**
 * Single entry point for ALL user-facing notifications about admin wallet
 * operations (credit / debit / transfer / withdraw), both on success and on
 * failure. Sends SMS (BulkSMS premium route) AND a branded email, always
 * including the resulting wallet balance where known.
 */
async function notifyWalletOperation(supabase: any, args: {
  authHeader?: string;
  email?: string | null;
  phone?: string | null;
  name?: string | null;
  title: string;
  smsText: string;
  lines: Array<[string, string]>;
  note?: string;
  failed?: boolean;
}) {
  const name = args.name || "User";
  let phone = args.phone || null;
  let email = args.email || null;
  if ((!phone || !email) && (args.email || args.name)) {
    try {
      const { data: emp } = await supabase
        .from("employees")
        .select("phone, email, name")
        .eq("email", args.email || "")
        .maybeSingle();
      phone = phone || emp?.phone || null;
      email = email || emp?.email || null;
    } catch (_) { /* best effort */ }
  }

  // ---- SMS (BulkSMS premium route for wallet operations)
  await sendSms(
    supabase,
    phone,
    args.smsText,
    name,
    args.authHeader,
    args.failed ? "admin_wallet_operation_failed" : "admin_wallet_operation",
    email,
  );

  // ---- Email (branded general-notification template)
  if (!email) return;
  try {
    const detail = args.lines.map(([k, v]) => `${k}: ${v}`).join("\n");
    const intro = args.failed
      ? "An administrator attempted a wallet operation on your account but it did NOT complete. The operation may be retried."
      : "An administrator has performed the following operation on your wallet.";
    const message = `${intro}\n\n${detail}${args.note ? `\n\n${args.note}` : ""}\n\nIf you did not expect this, contact Administration or Finance immediately.`;
    const emailKey = `wallet-op-email-${args.email}-${args.failed ? "failed" : "done"}-${args.title || ""}-${Date.now()}`;
    await supabase.functions.invoke("send-transactional-email", {
      body: {
        templateName: "general-notification",
        recipientEmail: email,
        idempotencyKey: emailKey,
        templateData: {
          subject: args.title || (args.failed ? "Wallet operation did not complete" : "Wallet update from Great Agro Coffee"),
          title: args.title || (args.failed ? "Wallet Operation Not Completed" : "Wallet Update"),
          recipientName: name,
          message,
        },
      },
    });
  } catch (e) {
    console.warn("[admin-wallet-op] email send failed:", (e as Error).message);
  }


}


// ------------------------------------------------------------------ OTP utils
function generateOtp(): string {
  return sixDigitCode();
}

async function hashOtp(code: string, opId: string): Promise<string> {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(`${opId}:${code}`));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function getLedgerBalance(supabase: any, userId: string): Promise<number> {
  // Canonical source of truth. Never sum ledger_entries client-side here: the
  // PostgREST default 1000-row cap silently truncates users with long histories
  // (e.g. 2,000+ loyalty rows) and reports a false negative balance.
  const { data, error } = await supabase.rpc("get_effective_wallet_balance", {
    p_user_id: userId,
  });
  if (error) throw new Error(`Failed to read wallet balance: ${error.message}`);
  return Number(data) || 0;
}


async function postLedger(supabase: any, args: {
  user_id: string;
  entry_type: "DEPOSIT" | "WITHDRAWAL" | "ADJUSTMENT";
  amount: number;
  reference: string;
  source_category: string;
  metadata: Record<string, unknown>;
}) {
  const { error } = await supabase.from("ledger_entries").insert({
    user_id: args.user_id,
    entry_type: args.entry_type,
    amount: args.amount,
    reference: args.reference,
    source_category: args.source_category,
    metadata: args.metadata,
  });
  if (error) throw new Error(`ledger insert failed: ${error.message}`);
}

// Records an admin-initiated overdraft draw (and its access fee) on the
// overdraft account + transactions so it appears on the Overdraft page.
async function recordOverdraftUsage(supabase: any, args: {
  user_id: string;
  email?: string | null;
  name?: string | null;
  draw: number;
  fee: number;
  reference: string;
  reason?: string | null;
}) {
  try {
    if (!(args.draw > 0)) return;
    let { data: account } = await supabase
      .from("overdraft_accounts")
      .select("*")
      .eq("user_id", args.user_id)
      .eq("status", "active")
      .maybeSingle();

    if (!account) {
      const { data: created } = await supabase
        .from("overdraft_accounts")
        .insert({
          user_id: args.user_id,
          employee_email: args.email || null,
          employee_name: args.name || null,
          status: "active",
          approved_limit: Math.max(100000, Math.ceil((args.draw + args.fee) / 1000) * 1000),
          outstanding_balance: 0,
          total_drawn: 0,
          approved_by: "SYSTEM_ADMIN_WALLET_OP",
          approved_at: new Date().toISOString(),
          auto_managed: true,
        })
        .select("*")
        .maybeSingle();
      account = created;
    }
    if (!account) return;

    const total = args.draw + args.fee;
    const newOutstanding = Number(account.outstanding_balance || 0) + total;

    await supabase.from("overdraft_accounts").update({
      outstanding_balance: newOutstanding,
      total_drawn: Number(account.total_drawn || 0) + args.draw,
      last_used_at: new Date().toISOString(),
      first_negative_at: account.first_negative_at || new Date().toISOString(),
    }).eq("id", account.id);

    const rows: any[] = [{
      account_id: account.id,
      user_id: args.user_id,
      transaction_type: "draw",
      amount: args.draw,
      balance_after: newOutstanding,
      reference: `${args.reference}-ODDRAW`,
      metadata: { source: "admin_wallet_operation", reason: args.reason || null },
    }];
    if (args.fee > 0) {
      rows.push({
        account_id: account.id,
        user_id: args.user_id,
        transaction_type: "fee",
        amount: args.fee,
        balance_after: newOutstanding,
        reference: `${args.reference}-ODFEE`,
        metadata: { source: "admin_wallet_operation", fee_rate: 0.0275, draw_amount: args.draw },
      });
    }
    await supabase.from("overdraft_transactions").insert(rows);
  } catch (e) {
    console.error("[admin-wallet-op] overdraft record failed:", (e as Error).message);
  }
}

/**
 * Reverses every wallet debit already posted for an operation (principal,
 * service fee, overdraft access fee) and undoes the overdraft usage.
 * Idempotent: a debit that already has a `-REV` counter-entry is skipped.
 * Used when a payout gateway rejects the transfer after the wallet was
 * debited, and when an admin rejects an operation that had already debited.
 */
async function reverseOperationLedger(supabase: any, opId: string, note: string): Promise<number> {
  let reversed = 0;
  try {
    const { data: debits } = await supabase
      .from("ledger_entries")
      .select("id, user_id, amount, reference, source_category, metadata")
      .eq("entry_type", "WITHDRAWAL")
      .eq("metadata->>admin_wallet_operation_id", opId);

    if (!debits || debits.length === 0) return 0;

    const refs = debits.map((d: any) => `${d.reference}-REV`);
    const { data: existing } = await supabase
      .from("ledger_entries")
      .select("reference")
      .in("reference", refs);
    const done = new Set((existing || []).map((r: any) => r.reference));

    let odTotal = 0;
    for (const d of debits) {
      const revRef = `${d.reference}-REV`;
      if (done.has(revRef)) continue;
      const amt = Math.abs(Number(d.amount) || 0);
      if (!(amt > 0)) continue;
      const { error } = await supabase.from("ledger_entries").insert({
        user_id: d.user_id,
        entry_type: "DEPOSIT",
        amount: amt,
        reference: revRef,
        source_category: "REFUND",
        metadata: {
          description: `Reversal — ${note}`,
          admin_wallet_operation_id: opId,
          reverses_reference: d.reference,
          ...(d.source_category === "WITHDRAW_FEE" ? { type: "withdrawal_fee_refund" } : {}),
          bypass_treasury_check: true,
        },
      });
      if (!error) {
        reversed += amt;
        odTotal += amt;
      }
    }

    // Undo the overdraft usage recorded for this operation
    if (odTotal > 0) {
      const userId = debits[0].user_id;
      const { data: account } = await supabase
        .from("overdraft_accounts")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "active")
        .maybeSingle();
      if (account && Number(account.outstanding_balance || 0) > 0) {
        const { data: odTx } = await supabase
          .from("overdraft_transactions")
          .select("amount, transaction_type")
          .eq("account_id", account.id)
          .like("reference", `%${opId.slice(0, 8)}%`);
        const drawn = (odTx || []).reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
        const undo = Math.min(Number(account.outstanding_balance), drawn || 0);
        if (undo > 0) {
          await supabase.from("overdraft_accounts").update({
            outstanding_balance: Number(account.outstanding_balance) - undo,
          }).eq("id", account.id);
        }
      }
    }
  } catch (e) {
    console.error("[admin-wallet-op] reversal failed:", (e as Error).message);
  }
  return reversed;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return respond(false, { error: "Unauthorized" });

    const supabaseAuth = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await supabaseAuth.auth.getUser();
    if (userErr || !userData?.user?.email) return respond(false, { error: "Invalid token" });

    const actorId = userData.user.id;
    const actorEmail = userData.user.email;
    const supabase = createClient(supabaseUrl, serviceKey);

    // Verify actor is an administrator
    const { data: actorEmp } = await supabase
      .from("employees")
      .select("role, name, permissions, department")
      .eq("email", actorEmail)
      .maybeSingle();
    const actorRole = actorEmp?.role || "";
    const perms: string[] = Array.isArray((actorEmp as any)?.permissions) ? (actorEmp as any).permissions : [];
    const isFinance = actorRole === "Finance" || perms.includes("Finance:approve") || perms.includes("Finance:process");
    const isAdmin = actorRole === "Administrator" || actorRole === "Super Admin";
    const peekBody = await req.clone().json().catch(() => ({}));
    const isFinanceAction = ["finance_release", "finance_list", "reject"].includes(peekBody?.action);
    if (!isAdmin && !(isFinanceAction && isFinance)) return respond(false, { error: "Forbidden: administrators only" });

    // Super administrators may execute wallet operations instantly (no co-signer).
    const SUPER_ADMIN_EMAILS = [
      "fauzakusa@greatpearlcoffee.com",
      "kelvifauza@gmail.com",
      "nickscott@greatpearlcoffee.com",
    ];
    const isSuperAdmin =
      actorRole === "Super Admin" || SUPER_ADMIN_EMAILS.includes((actorEmail || "").toLowerCase());

    const body = await req.json();
    const action = body.action as string;

    // ---------------------------------------------------------------- CREATE
    if (action === "create") {
      const {
        operation_type, target_email, amount, reason,
        destination_email, payout_provider, allow_overdraft,
        confirmation_method,
      } = body;

      if (!["credit", "debit", "transfer", "withdraw"].includes(operation_type)) {
        return respond(false, { error: "Invalid operation_type" });
      }
      const numAmount = Number(amount);
      if (!numAmount || numAmount <= 0) return respond(false, { error: "Amount must be > 0" });
      if (!target_email) return respond(false, { error: "target_email required" });
      if (!reason || String(reason).trim().length < 3) return respond(false, { error: "Reason required (min 3 chars)" });

      let confMethod: string =
        confirmation_method === "user_otp" ? "user_otp"
        : confirmation_method === "instant" ? "instant"
        : "second_admin";
      if (confMethod === "instant" && !isSuperAdmin) {
        return respond(false, { error: "Only a super administrator can execute instantly" });
      }
      // Separation of duties: nobody may instantly move money INTO their own wallet.
      {
        const me = String(actorEmail || "").toLowerCase().trim();
        const tgt = String(target_email || "").toLowerCase().trim();
        const dst = String(destination_email || "").toLowerCase().trim();
        const benefitsActor =
          (operation_type === "credit" && tgt === me) ||
          (operation_type === "transfer" && dst === me);
        if (benefitsActor && confMethod !== "second_admin") {
          return respond(false, { error: "You cannot instantly credit your own wallet. Use second-administrator approval." });
        }
      }

      const { data: target } = await supabase
        .from("employees")
        .select("id, auth_user_id, name, email, phone")
        .eq("email", target_email)
        .maybeSingle();
      if (!target) return respond(false, { error: "Target employee not found" });
      const destination_phone = target.phone ? normalizePhone(target.phone) : null;

      // Always operate on the wallet identity that actually holds the ledger:
      // auth_user_id first, unified id next, employees.id only as a last resort.
      const { data: targetUid } = await supabase.rpc("get_unified_user_id", { input_email: target.email });
      const targetUserId = (target as any).auth_user_id || targetUid || target.id;

      let destUserId: string | null = null;
      let destName: string | null = null;
      if (operation_type === "transfer") {
        if (!destination_email) return respond(false, { error: "destination_email required for transfer" });
        if (destination_email === target_email) return respond(false, { error: "Source and destination cannot be same" });
        const { data: dest } = await supabase
          .from("employees").select("id, auth_user_id, name, email").eq("email", destination_email).maybeSingle();
        if (!dest) return respond(false, { error: "Destination employee not found" });
        const { data: destUid } = await supabase.rpc("get_unified_user_id", { input_email: dest.email });
        destUserId = (dest as any).auth_user_id || destUid || dest.id;
        destName = dest.name;
      }

      let serviceFee = 0;
      if (operation_type === "withdraw") {
        if (!destination_phone) return respond(false, { error: "destination_phone required for withdraw" });
        if (!payout_provider || !["gosentepay", "yo", "cash"].includes(payout_provider)) {
          return respond(false, { error: "payout_provider required (gosentepay|yo|cash)" });
        }
        serviceFee = computeWithdrawFee(numAmount);
      }

      // If OTP mode, phone is required so we can SMS the code.
      if (confMethod === "user_otp" && !target.phone) {
        return respond(false, { error: "Target user has no phone on file; OTP confirmation not possible." });
      }

      // Pre-generate OTP + hash so we can store it atomically with the row.
      let otpPlain: string | null = null;
      let otpHash: string | null = null;
      let otpExpiresAt: string | null = null;
      if (confMethod === "user_otp") {
        otpPlain = generateOtp();
        // hashOtp needs an ID; use a random ref (final ID unknown yet). We'll re-hash post-insert.
        otpExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 min
      }

      const { data: inserted, error: insErr } = await supabase
        .from("admin_wallet_operations")
        .insert({
          operation_type,
          target_user_id: targetUserId,
          target_email: target.email,
          target_name: target.name,
          target_phone: target.phone,
          amount: numAmount,
          reason: String(reason).trim(),
          destination_user_id: destUserId,
          destination_email: operation_type === "transfer" ? destination_email : null,
          destination_name: destName,
          destination_phone: operation_type === "withdraw" ? destination_phone : null,
          payout_provider: operation_type === "withdraw" ? payout_provider : null,
          service_fee: serviceFee,
          allow_overdraft: !!allow_overdraft,
          initiated_by: actorId,
          initiated_by_email: actorEmail,
          initiated_by_name: actorEmp?.name || actorEmail,
          confirmation_method: confMethod,
          otp_expires_at: otpExpiresAt,
        })
        .select("*")
        .single();
      if (insErr) return respond(false, { error: insErr.message });

      // Now that we have op.id, hash OTP and persist, then SMS the user.
      if (confMethod === "user_otp" && otpPlain) {
        const h = await hashOtp(otpPlain, inserted.id);
        await supabase.from("admin_wallet_operations")
          .update({ otp_hash: h })
          .eq("id", inserted.id);

        const opLabel =
          operation_type === "credit" ? `credit UGX ${numAmount.toLocaleString()} to your wallet` :
          operation_type === "debit" ? `debit UGX ${numAmount.toLocaleString()} from your wallet` :
          operation_type === "transfer" ? `transfer UGX ${numAmount.toLocaleString()} from your wallet to ${destName || destination_email}` :
          `withdraw UGX ${numAmount.toLocaleString()} from your wallet to ${destination_phone}`;

        const msg = `Great Agro: Admin ${actorEmp?.name || actorEmail} requests to ${opLabel}. Reason: ${String(reason).trim()}. Confirm with code ${otpPlain} (valid 15 min). If not you, reply STOP.`;
        await sendSms(supabase, target.phone, msg, target.name, authHeader);

        return respond(true, {
          operation: inserted,
          message: `OTP sent to ${target.name || target.email} for confirmation`,
          confirmation_method: "user_otp",
        });
      }

      return respond(true, {
        operation: inserted,
        message: confMethod === "instant"
          ? "Request created — executing instantly"
          : "Request created, awaiting second admin approval",
        confirmation_method: confMethod,
      });
    }

    // ----------------------------------------------------------- FINANCE LIST
    if (action === "finance_list") {
      const { data: rows, error } = await supabase
        .from("admin_wallet_operations")
        .select("id, operation_type, amount, reason, target_email, target_name, destination_email, destination_phone, payout_provider, status, initiated_by_name, initiated_by_email, approved_by_name, approved_at, finance_released_by_name, finance_released_at, executed_at, ledger_reference, gateway_reference, execution_error, created_at")
        .in("status", ["awaiting_finance", "completed", "failed", "rejected", "uncertain"])
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) return respond(false, { error: error.message });
      return respond(true, { operations: rows || [] });
    }

    // ---------------------------------------------------------------- REJECT
    if (action === "reject") {
      const { operation_id, rejected_reason } = body;
      if (!operation_id) return respond(false, { error: "operation_id required" });
      const { data: op } = await supabase
        .from("admin_wallet_operations").select("*").eq("id", operation_id).maybeSingle();
      if (!op) return respond(false, { error: "Operation not found" });
      if (!isAdmin && op.status !== "awaiting_finance") return respond(false, { error: "Finance can only reject operations awaiting release" });
      if (!["pending", "awaiting_finance"].includes(op.status)) return respond(false, { error: `Cannot reject a ${op.status} operation` });
      {
        const { data: part } = await supabase.from("partial_payments").select("id, paid_amount, balance").eq("source_type", "wallet_op").eq("source_id", op.id).maybeSingle();
        const paid = Number(part?.paid_amount || 0);
        if (paid > 0) {
          // Part already paid: each paid part debited the wallet on its own, and the
          // unpaid balance was never taken. Close only the unpaid balance — keep the
          // paid parts' debits and do not refund anything.
          const dropped = Math.max(0, Number(part?.balance || 0));
          const { error: uErr } = await supabase.from("admin_wallet_operations").update({
            status: "rejected",
            rejected_reason: rejected_reason || null,
            metadata: { ...(op.metadata || {}), part_paid_on_reject: paid, unpaid_balance_rejected: dropped, rejected_by_email: actorEmail, rejected_by_name: actorEmp?.name || actorEmail, rejected_at: new Date().toISOString() },
          }).eq("id", operation_id).eq("status", op.status);
          if (uErr) return respond(false, { error: uErr.message });
          await supabase.from("partial_payments").update({ status: "balance_rejected", updated_at: new Date().toISOString() }).eq("id", part!.id);
          await supabase.from("audit_logs").insert({ action: "wallet_op_balance_rejected", table_name: "admin_wallet_operations", record_id: operation_id, performed_by: actorEmail, reason: rejected_reason || null, record_data: { paid, unpaid_balance_rejected: dropped } } as any).then(() => {}, () => {});
          return respond(true, { message: `Remaining ${ugx(dropped)} rejected. The ${ugx(paid)} already paid stays recorded; nothing more will be taken from the wallet.`, refunded: 0 });
        }
      }

      // If a previous attempt already debited the wallet (payout then failed),
      // return that money before closing the operation.
      const refunded = await reverseOperationLedger(
        supabase,
        operation_id,
        `admin wallet ${op.operation_type} rejected`,
      );

      await supabase.from("admin_wallet_operations").update({
        status: "rejected",
        approved_by: actorId,
        approved_by_email: actorEmail,
        approved_by_name: actorEmp?.name || actorEmail,
        approved_at: new Date().toISOString(),
        rejected_reason: rejected_reason || null,
        metadata: { ...(op.metadata || {}), refunded_on_reject: refunded },
      }).eq("id", operation_id);

      if (refunded > 0) {
        try {
          const bal = await getLedgerBalance(supabase, op.target_user_id);
          await notifyWalletOperation(supabase, {
            authHeader,
            email: op.target_email,
            phone: op.target_phone,
            name: op.target_name,
            title: `Wallet Refund — ${ugx(refunded)}`,
            smsText: `Dear ${op.target_name || "User"}, a failed wallet ${op.operation_type} of ${ugx(refunded)} was cancelled and the money returned to your wallet. New balance: ${ugx(bal)}.`,
            lines: [
              ["Operation", "Refund of a failed withdrawal"],
              ["Amount returned", ugx(refunded)],
              ["New wallet balance", ugx(bal)],
            ],
          });
        } catch (_) { /* best effort */ }
      }

      return respond(true, { message: refunded > 0 ? `Operation rejected — ${ugx(refunded)} returned to the wallet` : "Operation rejected", refunded });
    }

    // ---------------------------------------------------------------- APPROVE
    if (action === "approve" || action === "confirm_otp" || action === "finance_release") {
      const { operation_id, otp_code } = body;
      if (!operation_id) return respond(false, { error: "operation_id required" });

      let op: any = null;
      let opErr: any = null;

      if (action === "finance_release") {
        if (!isFinance && !isSuperAdmin) return respond(false, { error: "Only Finance can release this operation" });
        const { data: cand } = await supabase.from("admin_wallet_operations").select("*").eq("id", operation_id).maybeSingle();
        if (!cand) return respond(false, { error: "Operation not found" });
        if (cand.status !== "awaiting_finance") return respond(false, { error: `Cannot release a ${cand.status} operation` });
        {
          const { data: part } = await supabase.from("partial_payments").select("paid_amount").eq("source_type", "wallet_op").eq("source_id", operation_id).maybeSingle();
          if (Number(part?.paid_amount || 0) > 0) return respond(false, { error: "Part of this withdrawal is already paid. Use \"Pay balance\" to pay the rest." });
        }
        if (cand.initiated_by === actorId || (cand.approved_by_email || "").toLowerCase() === actorEmail.toLowerCase()) {
          return respond(false, { error: "Separation of duties: you created or approved this operation, so another Finance officer must release it." });
        }
        // Finance chooses how a withdrawal is paid: cash, GosentePay, Yo or bank.
        const method = String(body.payout_method || "").toLowerCase();
        const methodPatch: Record<string, unknown> = {};
        if (cand.operation_type === "withdraw" && method) {
          if (!["cash", "gosentepay", "yo", "bank"].includes(method)) return respond(false, { error: "Invalid payment method" });
          if (method === "bank") {
            const { bank_name, account_number, account_name, branch } = body;
            if (!bank_name || !account_number || !account_name) return respond(false, { error: "Bank name, account number and account name are required" });
            const bankRef = `BNK-AWO-${cand.id.slice(0, 8)}`;
            const { data: claimed } = await supabase.from("admin_wallet_operations").update({
              status: "completed",
              finance_released_by_email: actorEmail,
              finance_released_by_name: actorEmp?.name || actorEmail,
              finance_released_at: new Date().toISOString(),
              executed_at: new Date().toISOString(),
              gateway_reference: bankRef,
              execution_error: null,
            }).eq("id", operation_id).eq("status", "awaiting_finance").select("id").maybeSingle();
            if (!claimed) return respond(false, { error: "Request status changed; refresh and retry." });
            const { error: bErr } = await supabase.from("bank_deposit_requests").insert({
              user_id: cand.target_user_id, employee_email: cand.target_email, employee_name: cand.target_name || cand.target_email,
              amount: Number(cand.amount), fee: computeWithdrawFee(Number(cand.amount)), total_deducted: Number(cand.amount) + computeWithdrawFee(Number(cand.amount)),
              bank_name: String(bank_name).trim(), branch: branch ? String(branch).trim() : null,
              account_number: String(account_number).trim(), account_name: String(account_name).trim(),
              reference: bankRef, status: "pending_admin",
            });
            if (bErr) {
              await supabase.from("admin_wallet_operations").update({ status: "awaiting_finance", finance_released_at: null, finance_released_by_email: null, finance_released_by_name: null, executed_at: null, gateway_reference: null, execution_error: `Bank request failed: ${bErr.message}` }).eq("id", operation_id);
              return respond(false, { error: `Could not create bank request: ${bErr.message}` });
            }
            return respond(true, { message: "Sent to admin for bank payment", reference: bankRef, bank: true });
          }
          methodPatch.payout_provider = method;
          methodPatch.service_fee = computeWithdrawFee(Number(cand.amount));
          if (method !== "cash") {
            const ph = String(body.destination_phone || cand.destination_phone || "").trim();
            if (!ph) return respond(false, { error: "Mobile money number required" });
            if (!/^256\d{9}$/.test(String(normalizePhone(ph) || ""))) return respond(false, { error: "Enter a valid mobile money number" });
            methodPatch.destination_phone = ph;
            // Finance may type or change the number before paying (owner's decision, 26 Dec 2026); recorded with their name.
            if (normalizePhone(ph) !== normalizePhone(cand.destination_phone || "")) {
              await supabase.from("audit_logs").insert({ action: "PAYMENT_NUMBER_CHANGED", table_name: "admin_wallet_operations", record_id: operation_id, performed_by: actorEmail, department: "Finance", reason: `Payment number changed from ${cand.destination_phone || "none"} to ${ph} at release`, record_data: { from: cand.destination_phone || null, to: ph } } as any).then(() => {}, () => {});
            }
            if (cand.payout_provider === "cash" || !Number(cand.service_fee)) methodPatch.service_fee = computeWithdrawFee(Number(cand.amount));
          }
        }
        const res = await supabase.from("admin_wallet_operations").update({
          ...methodPatch,
          status: "approved",
          finance_released_by_email: actorEmail,
          finance_released_by_name: actorEmp?.name || actorEmail,
          finance_released_at: new Date().toISOString(),
        }).eq("id", operation_id).eq("status", "awaiting_finance").select("*").maybeSingle();
        op = res.data; opErr = res.error;
        if (opErr) return respond(false, { error: opErr.message });
        if (!op) return respond(false, { error: "Request status changed; refresh and retry." });
      } else if (action === "approve") {
        // Atomic claim: pending -> approved.
        // Normal flow requires a *different* admin (second_admin). Super admins can
        // self-execute operations they created with confirmation_method = 'instant'.
        let q = supabase
          .from("admin_wallet_operations")
          .update({
            status: "approved",
            approved_by: actorId,
            approved_by_email: actorEmail,
            approved_by_name: actorEmp?.name || actorEmail,
            approved_at: new Date().toISOString(),
          })
          .eq("id", operation_id)
          .eq("status", "pending");
        if (isSuperAdmin) {
          q = q.in("confirmation_method", ["second_admin", "instant"]);
        } else {
          q = q.eq("confirmation_method", "second_admin").neq("initiated_by", actorId);
        }
        const res = await q.select("*").maybeSingle();
        op = res.data; opErr = res.error;
        if (opErr) return respond(false, { error: opErr.message });
        if (!op) {
          return respond(false, {
            error: "Cannot approve: not pending, you initiated it, or it uses OTP confirmation.",
          });
        }
      } else {
        // confirm_otp — verify code and atomically claim.
        if (!otp_code || String(otp_code).trim().length < 4) {
          return respond(false, { error: "OTP code required" });
        }
        const { data: candidate } = await supabase
          .from("admin_wallet_operations")
          .select("*")
          .eq("id", operation_id)
          .maybeSingle();
        if (!candidate) return respond(false, { error: "Operation not found" });
        if (candidate.status !== "pending") return respond(false, { error: `Cannot confirm a ${candidate.status} operation` });
        if (candidate.confirmation_method !== "user_otp") return respond(false, { error: "This request does not use OTP confirmation" });
        if (!candidate.otp_hash || !candidate.otp_expires_at) return respond(false, { error: "OTP not set on this request" });
        if (new Date(candidate.otp_expires_at).getTime() < Date.now()) {
          return respond(false, { error: "OTP has expired. Ask the admin to re-issue the request." });
        }
        if ((candidate.otp_attempts || 0) >= 5) {
          return respond(false, { error: "Too many attempts. Ask the admin to re-issue the request." });
        }
        const givenHash = await hashOtp(String(otp_code).trim(), candidate.id);
        if (givenHash !== candidate.otp_hash) {
          await supabase.from("admin_wallet_operations")
            .update({ otp_attempts: (candidate.otp_attempts || 0) + 1 })
            .eq("id", operation_id);
          return respond(false, { error: "Invalid OTP code" });
        }
        // Atomic claim
        const res = await supabase
          .from("admin_wallet_operations")
          .update({
            status: "approved",
            approved_at: new Date().toISOString(),
            otp_confirmed_at: new Date().toISOString(),
            otp_confirmed_by: actorEmail,
            approved_by_email: actorEmail,
            approved_by_name: actorEmp?.name || actorEmail,
            approved_by: actorId,
          })
          .eq("id", operation_id)
          .eq("status", "pending")
          .select("*")
          .maybeSingle();
        op = res.data; opErr = res.error;
        if (opErr) return respond(false, { error: opErr.message });
        if (!op) return respond(false, { error: "Request status changed; refresh and retry." });
      }

      // Only a super admin's own "Execute now" runs without Finance. Everything
      // else waits for Finance to release the money.
      const superInstant = action === "approve" && isSuperAdmin && op.confirmation_method === "instant";
      if (action !== "finance_release" && !superInstant) {
        const { error: afErr } = await supabase.from("admin_wallet_operations").update({ status: "awaiting_finance" }).eq("id", op.id);
        if (afErr) {
          console.error("awaiting_finance update failed", afErr.message);
          return respond(false, { error: `Approved but could not send to Finance: ${afErr.message}` });
        }
        return respond(true, { message: "Approved by admin. Awaiting Finance to release.", awaiting_finance: true });
      }

      // ------------------------------------------------------------ EXECUTE
      const ref = `AWO-${op.id.slice(0, 8)}-${Date.now()}`;
      const amount = Number(op.amount);
      let overdraftAccessFee = 0;
      let odPortion = 0;

      let externalEffectDone = false;
      let providerAttempted = false;
      let providerRejected = false;
      let externalGatewayRef: string | null = null;
      try {
        if (op.operation_type === "credit") {
          await postLedger(supabase, {
            user_id: op.target_user_id,
            entry_type: "DEPOSIT",
            amount,
            reference: ref,
            source_category: "ADMIN_ADJUSTMENT",
            metadata: {
              description: `Admin credit: ${op.reason}`,
              admin_wallet_operation_id: op.id,
              initiated_by: op.initiated_by_email,
              approved_by: actorEmail,
            },
          });
          const newBal = await getLedgerBalance(supabase, op.target_user_id);
          await notifyWalletOperation(supabase, {
            authHeader,
            email: op.target_email,
            phone: op.target_phone,
            name: op.target_name,
            title: `Wallet Credited — ${ugx(amount)}`,
            smsText: `Dear ${op.target_name || "User"}, ${ugx(amount)} has been CREDITED to your wallet by admin. Reason: ${op.reason}. New balance: ${ugx(newBal)}. Ref ${ref}.`,
            lines: [
              ["Operation", "Credit"],
              ["Amount", ugx(amount)],
              ["Reason", String(op.reason || "-")],
              ["New wallet balance", ugx(newBal)],
              ["Reference", ref],
              ["Approved by", String(actorEmail || "-")],
            ],
          });

        }

        else if (op.operation_type === "debit") {
          const bal = await getLedgerBalance(supabase, op.target_user_id);
          const afterBal = bal - amount;
          if (afterBal < 0 && !op.allow_overdraft) {
            throw new Error(`Insufficient funds. Balance UGX ${bal.toLocaleString()}, requested UGX ${amount.toLocaleString()}. Enable "allow overdraft" to proceed.`);
          }
          if (afterBal < 0) {
            odPortion = Math.min(amount, -afterBal);
            overdraftAccessFee = Math.round((odPortion * OD_ACCESS_FEE_BPS) / 10000);
          }
          await postLedger(supabase, {
            user_id: op.target_user_id, entry_type: "WITHDRAWAL", amount, reference: ref,
            // An account-only debit returns funds to General, even when funded
            // partly by overdraft. Only the withdraw branch pays outside.
            source_category: "ADMIN_ADJUSTMENT",
            metadata: {
              description: `Admin debit: ${op.reason}`,
              admin_wallet_operation_id: op.id,
              overdraft_portion: odPortion,
            },
          });
          if (overdraftAccessFee > 0) {
            await postLedger(supabase, {
              user_id: op.target_user_id, entry_type: "WITHDRAWAL", amount: overdraftAccessFee, reference: `${ref}-ODFEE`,
              source_category: "OVERDRAFT_FEE",
              metadata: { description: "2.75% overdraft access fee", admin_wallet_operation_id: op.id },
            });
          }
          await recordOverdraftUsage(supabase, {
            user_id: op.target_user_id, email: op.target_email, name: op.target_name,
            draw: odPortion, fee: overdraftAccessFee, reference: ref, reason: op.reason,
          });
          const newBal = await getLedgerBalance(supabase, op.target_user_id);
          await notifyWalletOperation(supabase, {
            authHeader,
            email: op.target_email,
            phone: op.target_phone,
            name: op.target_name,
            title: `Wallet Debited — ${ugx(amount)}`,
            smsText: `Dear ${op.target_name || "User"}, ${ugx(amount)} has been DEBITED from your wallet by admin. Reason: ${op.reason}.${overdraftAccessFee > 0 ? ` Overdraft fee: ${ugx(overdraftAccessFee)}.` : ""} New balance: ${ugx(newBal)}. Ref ${ref}.`,
            lines: [
              ["Operation", "Debit"],
              ["Amount", ugx(amount)],
              ...(overdraftAccessFee > 0 ? [["Overdraft drawn", ugx(odPortion)] as [string, string], ["Overdraft access fee (2.75%)", ugx(overdraftAccessFee)] as [string, string]] : []),
              ["Reason", String(op.reason || "-")],
              ["New wallet balance", ugx(newBal)],
              ["Reference", ref],
              ["Approved by", String(actorEmail || "-")],
            ],
            note: newBal < 0 ? "Your wallet is currently in overdraft (negative balance). It will be recovered automatically from future credits." : undefined,
          });

        }

        else if (op.operation_type === "transfer") {
          const bal = await getLedgerBalance(supabase, op.target_user_id);
          const afterBal = bal - amount;
          if (afterBal < 0 && !op.allow_overdraft) {
            throw new Error(`Insufficient funds. Balance UGX ${bal.toLocaleString()}.`);
          }
          if (afterBal < 0) {
            odPortion = Math.min(amount, -afterBal);
            overdraftAccessFee = Math.round((odPortion * OD_ACCESS_FEE_BPS) / 10000);
          }
          await postLedger(supabase, {
            user_id: op.target_user_id, entry_type: "WITHDRAWAL", amount, reference: `${ref}-OUT`,
            source_category: "TRANSFER_OUT",
            metadata: {
              description: `Admin transfer to ${op.destination_name || op.destination_email}: ${op.reason}`,
              admin_wallet_operation_id: op.id,
              destination_email: op.destination_email,
            },
          });
          if (overdraftAccessFee > 0) {
            await postLedger(supabase, {
              user_id: op.target_user_id, entry_type: "WITHDRAWAL", amount: overdraftAccessFee, reference: `${ref}-ODFEE`,
              source_category: "OVERDRAFT_FEE",
              metadata: { description: "2.75% overdraft access fee", admin_wallet_operation_id: op.id },
            });
          }
          await recordOverdraftUsage(supabase, {
            user_id: op.target_user_id, email: op.target_email, name: op.target_name,
            draw: odPortion, fee: overdraftAccessFee, reference: ref, reason: op.reason,
          });
          await postLedger(supabase, {
            user_id: op.destination_user_id!, entry_type: "DEPOSIT", amount, reference: `${ref}-IN`,
            source_category: "TRANSFER_IN",
            metadata: {
              description: `Admin transfer from ${op.target_name || op.target_email}: ${op.reason}`,
              admin_wallet_operation_id: op.id,
              source_email: op.target_email,
            },
          });
          externalEffectDone = true;
          const srcBal = await getLedgerBalance(supabase, op.target_user_id);
          const dstBal = await getLedgerBalance(supabase, op.destination_user_id!);
          const { data: destEmp } = await supabase.from("employees").select("phone, email").eq("email", op.destination_email).maybeSingle();
          await notifyWalletOperation(supabase, {
            authHeader,
            email: op.target_email,
            phone: op.target_phone,
            name: op.target_name,
            title: `Wallet Transfer Out — ${ugx(amount)}`,
            smsText: `Dear ${op.target_name || "User"}, ${ugx(amount)} has been TRANSFERRED from your wallet to ${op.destination_name || op.destination_email} by admin. Reason: ${op.reason}. New balance: ${ugx(srcBal)}. Ref ${ref}.`,
            lines: [
              ["Operation", "Transfer out"],
              ["Amount", ugx(amount)],
              ["To", String(op.destination_name || op.destination_email || "-")],
              ...(overdraftAccessFee > 0 ? [["Overdraft access fee (2.75%)", ugx(overdraftAccessFee)] as [string, string]] : []),
              ["Reason", String(op.reason || "-")],
              ["New wallet balance", ugx(srcBal)],
              ["Reference", ref],
            ],
          });
          await notifyWalletOperation(supabase, {
            authHeader,
            email: op.destination_email || destEmp?.email,
            phone: destEmp?.phone,
            name: op.destination_name,
            title: `Wallet Credited — ${ugx(amount)}`,
            smsText: `Dear ${op.destination_name || "User"}, ${ugx(amount)} has been CREDITED to your wallet from ${op.target_name || op.target_email} by admin. New balance: ${ugx(dstBal)}. Ref ${ref}.`,
            lines: [
              ["Operation", "Transfer in"],
              ["Amount", ugx(amount)],
              ["From", String(op.target_name || op.target_email || "-")],
              ["Reason", String(op.reason || "-")],
              ["New wallet balance", ugx(dstBal)],
              ["Reference", ref],
            ],
          });

        }

        else if (op.operation_type === "withdraw") {
          const { data: recipient, error: recipientError } = await supabase.from('employees').select('phone,disabled,status').ilike('email',op.target_email).maybeSingle();
          if (op.payout_provider !== 'cash' && (recipientError || !recipient || (!op.finance_released_by_email && !recipient.phone) || recipient.disabled || String(recipient.status).toLowerCase() !== 'active' || (!op.finance_released_by_email && normalizePhone(recipient.phone) !== normalizePhone(op.destination_phone || '')))) throw new Error('Withdrawal destination must match the employee saved phone; create a new operation if it changed');
          const bal = await getLedgerBalance(supabase, op.target_user_id);
          const totalDebit = amount + Number(op.service_fee);
          const afterBal = bal - totalDebit;
          if (afterBal < 0 && !op.allow_overdraft) {
            throw new Error(`Insufficient funds. Balance UGX ${bal.toLocaleString()}, need UGX ${totalDebit.toLocaleString()}.`);
          }
          if (afterBal < 0) {
            odPortion = Math.min(totalDebit, -afterBal);
            overdraftAccessFee = Math.round((odPortion * OD_ACCESS_FEE_BPS) / 10000);
          }

          // Post wallet debit for principal
          await postLedger(supabase, {
            user_id: op.target_user_id, entry_type: "WITHDRAWAL", amount, reference: ref,
            source_category: "INSTANT_WITHDRAWAL",
            metadata: {
              description: `Admin-initiated withdrawal to ${op.destination_phone} (${op.payout_provider}): ${op.reason}`,
              admin_wallet_operation_id: op.id,
              destination_phone: op.destination_phone,
              provider: op.payout_provider,
              ...(op.payout_provider === "cash" ? { type: "cash_payout" } : {}),
            },
          });
          if (Number(op.service_fee) > 0) {
            await postLedger(supabase, {
              user_id: op.target_user_id, entry_type: "WITHDRAWAL", amount: Number(op.service_fee),
              reference: `${ref}-FEE`, source_category: "WITHDRAW_FEE",
              metadata: { description: "Withdrawal service fee", admin_wallet_operation_id: op.id },
            });
          }
          if (overdraftAccessFee > 0) {
            await postLedger(supabase, {
              user_id: op.target_user_id, entry_type: "WITHDRAWAL", amount: overdraftAccessFee,
              reference: `${ref}-ODFEE`, source_category: "OVERDRAFT_FEE",
              metadata: { description: "2.75% overdraft access fee", admin_wallet_operation_id: op.id },
            });
          }
          await recordOverdraftUsage(supabase, {
            user_id: op.target_user_id, email: op.target_email, name: op.target_name,
            draw: odPortion, fee: overdraftAccessFee, reference: ref, reason: op.reason,
          });

          // Trigger payout
          let gatewayRef: string | null = null;
          if (op.payout_provider === "gosentepay") {
            const gwRef = `AWO${Date.now()}${op.id.slice(0, 6)}`;
            providerAttempted = true;
            externalGatewayRef = gwRef;
            const res = await gosenteWithdraw({
              phone: op.destination_phone,
              amount,
              email: op.target_email || "admin@greatpearlcoffee.com",
              reason: op.reason.slice(0, 120),
              ref: gwRef,
            });
            gatewayRef = gwRef;
            if (!isGosenteSuccess(res.status, res.body)) {
              providerRejected = (res.status >= 400 && res.status < 500) || interpretGosenteTxStatus(res.body) === "failed";
              throw new Error(`GosentePay payout failed: ${JSON.stringify(res.body).slice(0, 300)}`);
            }
          } else if (op.payout_provider === "yo") {
            providerAttempted = true;
            externalGatewayRef = ref;
            const yoRes = await yoPayout({
              phone: normalizePhone(op.destination_phone),
              amount,
              narrative: `Wallet withdrawal - ${ref}`.slice(0, 120),
              privateRef: ref,
              unclear: "throw",
            });
            gatewayRef = yoRes.transactionRef || `YO-${Date.now()}`;
            // StatusCode -22 = accepted by Yo, awaiting extra authorization.
            // Treat as queued (not a failure) so we never double-submit.
            const yoPending = (yoRes.statusMessage || "").includes("StatusCode:-22");
            if (yoPending) {
              gatewayRef = yoRes.transactionRef || `YO-PENDING-AUTH-${Date.now()}`;
            } else if (!yoRes.success) {
              providerRejected = true;
              throw new Error(`Yo payout failed: ${yoRes.errorMessage || "unknown error"}`);
            }
          } else {
            gatewayRef = `CASH-${Date.now()}`;
          }
          externalEffectDone = true;
          externalGatewayRef = gatewayRef;

          const newBal = await getLedgerBalance(supabase, op.target_user_id);
          await notifyWalletOperation(supabase, {
            authHeader,
            email: op.target_email,
            phone: op.target_phone,
            name: op.target_name,
            title: `Wallet Withdrawal — ${ugx(amount)}`,
            smsText: `Dear ${op.target_name || "User"}, ${ugx(amount)} has been WITHDRAWN from your wallet by admin to ${op.destination_phone}. Fee: ${ugx(Number(op.service_fee))}${overdraftAccessFee > 0 ? `, OD fee: ${ugx(overdraftAccessFee)}` : ""}. New balance: ${ugx(newBal)}. Ref ${ref}.`,
            lines: [
              ["Operation", "Withdrawal"],
              ["Amount", ugx(amount)],
              ["Service fee", ugx(Number(op.service_fee))],
              ...(overdraftAccessFee > 0 ? [["Overdraft access fee (2.75%)", ugx(overdraftAccessFee)] as [string, string]] : []),
              ["Sent to", String(op.destination_phone || "-")],
              ["Provider", String(op.payout_provider || "-")],
              ["Reason", String(op.reason || "-")],
              ["New wallet balance", ugx(newBal)],
              ["Reference", ref],
            ],
          });


          await supabase.from("admin_wallet_operations").update({
            gateway_reference: gatewayRef,
          }).eq("id", op.id);
        }

        await supabase.from("admin_wallet_operations").update({
          status: "completed",
          executed_at: new Date().toISOString(),
          ledger_reference: ref,
          overdraft_access_fee: overdraftAccessFee,
          metadata: { ...(op.metadata || {}), overdraft_portion: odPortion },
        }).eq("id", op.id);

        return respond(true, { message: "Operation approved and executed", reference: ref });
      } catch (execErr) {
        const errMsg = (execErr as Error).message || "Execution failed";
        console.error("[admin-wallet-op] execution error:", errMsg);
        // A timeout, server error or duplicate-preparation error is not proof
        // that money was rejected. Retain the exact wallet debits and block a
        // new attempt until the provider outcome is reconciled.
        if (providerAttempted && !providerRejected && !externalEffectDone) {
          const reviewMessage = `Provider outcome uncertain; principal and charges remain secured. Do not retry. Reconcile ${externalGatewayRef || ref}. ${errMsg}`.slice(0, 500);
          await supabase.from("admin_wallet_operations").update({
            status: "uncertain",
            ledger_reference: ref,
            gateway_reference: externalGatewayRef,
            overdraft_access_fee: overdraftAccessFee,
            execution_error: reviewMessage,
            metadata: { ...(op.metadata || {}), overdraft_portion: odPortion, needs_review: true, uncertain_payout: true },
          }).eq("id", op.id);
          return respond(false, { payout_status: "uncertain", error: reviewMessage, reference: ref });
        }
        // If money already left (payout accepted by the gateway, or the
        // destination wallet was credited), NEVER refund or reopen — that
        // would duplicate funds. Record it as completed with a warning.
        if (externalEffectDone) {
          await supabase.from("admin_wallet_operations").update({
            status: "completed",
            executed_at: new Date().toISOString(),
            ledger_reference: ref,
            gateway_reference: externalGatewayRef,
            overdraft_access_fee: overdraftAccessFee,
            execution_error: `Post-payout step failed (funds already sent, not refunded): ${errMsg}`.slice(0, 500),
            metadata: { ...(op.metadata || {}), overdraft_portion: odPortion, post_payout_error: errMsg, needs_review: true },
          }).eq("id", op.id);
          return respond(true, { message: "Operation executed; a follow-up step failed and was logged for review.", reference: ref, warning: errMsg });
        }
        // Nothing left the system yet — safe to return the debited money.
        const refundedOnFail = await reverseOperationLedger(supabase, op.id, `failed ${op.operation_type}: ${errMsg.slice(0, 80)}`);
        // Roll the operation back to pending so a second admin can retry.
        // Keep the approval audit fields so we know who tried last.
        await supabase.from("admin_wallet_operations").update({
          status: op.finance_released_at ? "awaiting_finance" : "pending",
          execution_error: errMsg,
          ...(op.finance_released_at ? { finance_released_at: null, finance_released_by_email: null, finance_released_by_name: null } : { approved_by: null, approved_by_email: null, approved_by_name: null, approved_at: null }),
          metadata: { ...(op.metadata || {}), refunded_on_failure: refundedOnFail },
        }).eq("id", op.id);
        // Always tell the user, even when the operation failed.
        try {
          const failBal = await getLedgerBalance(supabase, op.target_user_id);
          await notifyWalletOperation(supabase, {
            authHeader,
            email: op.target_email,
            phone: op.target_phone,
            name: op.target_name,
            failed: true,
            title: `Wallet Operation Failed — ${ugx(amount)}`,
            smsText: `Dear ${op.target_name || "User"}, an admin wallet ${op.operation_type} of ${ugx(amount)} FAILED and was not completed.${refundedOnFail > 0 ? ` ${ugx(refundedOnFail)} has been returned to your wallet.` : ""} Current balance: ${ugx(failBal)}. Ref ${ref}.`,
            lines: [
              ["Operation", String(op.operation_type || "-")],
              ["Amount", ugx(amount)],
              ["Status", "Failed — not completed"],
              ...(refundedOnFail > 0 ? [["Returned to your wallet", ugx(refundedOnFail)] as [string, string]] : []),
              ["Reason given", String(op.reason || "-")],
              ["Failure detail", errMsg.slice(0, 200)],
              ["Current wallet balance", ugx(failBal)],
              ["Reference", ref],
            ],
          });
        } catch (_) { /* notification best-effort */ }
        return respond(false, { error: errMsg, retryable: true, refunded: refundedOnFail });
      }

    }

    return respond(false, { error: `Unknown action: ${action}` });
  } catch (err) {
    console.error("[admin-wallet-operation] fatal:", err);
    return respond(false, { error: (err as Error).message || "Internal error" });
  }
});