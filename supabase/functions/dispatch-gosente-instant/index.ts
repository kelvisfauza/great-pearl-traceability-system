import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { gosenteWithdraw, isGosenteSuccess, interpretGosenteTxStatus } from "../_shared/gosentepay.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function respond(ok: boolean, payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify({ ok, ...payload }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return respond(false, { error: "Unauthorized" });

    const supabaseAuth = createClient(supabaseUrl, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userErr } = await supabaseAuth.auth.getUser();
    if (userErr || !userData?.user?.email) return respond(false, { error: "Invalid token" });
    const adminEmail = userData.user.email;

    const supabase = createClient(supabaseUrl, svc);

    // Verify admin role
    const { data: adminEmp } = await supabase
      .from("employees").select("name, role, permissions").eq("email", adminEmail).maybeSingle();
    const role = (adminEmp?.role || "").toString();
    const perms: string[] = Array.isArray((adminEmp as any)?.permissions) ? (adminEmp as any).permissions : [];
    const isAdmin = ["Administrator", "Super Admin"].includes(role);
    const isFinance = role === "Finance" || perms.includes("Finance:approve") || perms.includes("Finance:process");

    const { instant_withdrawal_id, action, reason } = await req.json();

    if (action === "finance_list") {
      if (!isFinance && !isAdmin) return respond(false, { error: "Not allowed" });
      const { data: rows } = await supabase.from("instant_withdrawals").select("*")
        .eq("payout_status", "pending_finance").order("created_at", { ascending: true });
      const { data: recentRows } = await supabase.from("instant_withdrawals").select("*")
        .neq("payout_status", "pending_finance").order("created_at", { ascending: false }).limit(25);
      const nameOf = async (r: any) => {
        const { data: e } = await supabase.from("employees").select("name, email").or(`auth_user_id.eq.${r.user_id},id.eq.${r.user_id}`).maybeSingle();
        return { ...r, employee_name: e?.name || r.user_id, employee_email: e?.email || null };
      };
      const out = await Promise.all((rows || []).map(nameOf));
      const recent = await Promise.all((recentRows || []).map(nameOf));
      return respond(true, { withdrawals: out, recent });
    }
    if (!instant_withdrawal_id || instant_withdrawal_id === "x") return respond(false, { error: "Missing instant_withdrawal_id" });

    // Step 1 — admin approval only moves it to Finance; no money moves.
    if (action === "admin_approve") {
      if (!isAdmin) return respond(false, { error: "Only administrators can approve" });
      const { data: row } = await supabase.from("instant_withdrawals").select("user_id").eq("id", instant_withdrawal_id).maybeSingle();
      const { data: owner } = await supabase.from("employees").select("email").or(`auth_user_id.eq.${row?.user_id},id.eq.${row?.user_id}`).maybeSingle();
      if (owner?.email && owner.email === adminEmail) return respond(false, { error: "You cannot approve your own withdrawal" });
      const { data: upd } = await supabase.from("instant_withdrawals").update({
        payout_status: "pending_finance", admin_approved_by: adminEmp?.name || adminEmail, admin_approved_at: new Date().toISOString(),
      }).eq("id", instant_withdrawal_id).eq("payout_status", "pending_approval").select("id");
      if (!upd?.length) return respond(false, { error: "Already processed" });
      return respond(true, { awaiting_finance: true });
    }

    // Part-paid withdrawals can only be finished through "Pay balance"
    {
      const { data: pp } = await supabase.from("partial_payments").select("paid_amount, balance")
        .eq("source_type", "withdrawal").eq("source_id", instant_withdrawal_id).maybeSingle();
      if (pp && Number(pp.paid_amount) > 0) {
        return respond(false, { error: `UGX ${Number(pp.paid_amount).toLocaleString()} was already part-paid. Use "Pay balance" to pay the remaining UGX ${Number(pp.balance).toLocaleString()}.` });
      }
    }

    if (action === "finance_reject") {
      if (!isFinance) return respond(false, { error: "Only Finance can reject" });
      const { data: upd } = await supabase.from("instant_withdrawals").update({
        payout_status: "rejected", last_error: `Rejected by Finance: ${reason || "no reason given"}`.slice(0, 300),
        finance_released_by: adminEmp?.name || adminEmail, finance_released_at: new Date().toISOString(),
      }).eq("id", instant_withdrawal_id).in("payout_status", ["pending_finance", "pending_approval"]).select("*");
      if (!upd?.length) return respond(false, { error: "Already processed" });
      const iw = upd[0];
      // Refund every wallet debit held for this withdrawal (amount + fee)
      const { data: holds } = await supabase.from("ledger_entries").select("user_id, amount, reference")
        .eq("metadata->>instant_withdrawal_id", iw.id).lt("amount", 0);
      let refunded = 0;
      // Part already paid: the money that went out stays debited; return only the unpaid balance.
      const { data: part } = await supabase.from("partial_payments").select("id, paid_amount, balance")
        .eq("source_type", "withdrawal").eq("source_id", iw.id).maybeSingle();
      const partPaid = Number(part?.paid_amount || 0);
      if (partPaid > 0) {
        const held = (holds || []).reduce((s: number, h: any) => s + Math.abs(Number(h.amount)), 0);
        const back = Math.min(Math.max(0, Number(part!.balance || 0)), held);
        if (back > 0) {
          const { error: rErr } = await supabase.from("ledger_entries").insert({
            user_id: iw.user_id, entry_type: "DEPOSIT", amount: back, source_category: "REFUND",
            reference: `REFUND-BAL-IW-${iw.id}`,
            metadata: { type: "withdrawal_refund", instant_withdrawal_id: iw.id, bypass_treasury_check: true, part_paid: partPaid,
              description: `Refund — unpaid balance of part-paid withdrawal rejected by Finance${reason ? ` (${reason})` : ""}`, initiated_by: adminEmail },
          });
          if (!rErr) refunded = back; else console.error("balance refund insert failed", rErr);
        }
        await supabase.from("partial_payments").update({ status: "balance_rejected" }).eq("id", part!.id);
      }
      for (const h of (partPaid > 0 ? [] : holds || [])) {
        const amt = Math.abs(Number(h.amount));
        const { error: rErr } = await supabase.from("ledger_entries").insert({
          user_id: h.user_id, entry_type: "DEPOSIT", amount: amt, source_category: "REFUND",
          reference: `REFUND-${h.reference}`,
          metadata: { type: "withdrawal_refund", instant_withdrawal_id: iw.id, bypass_treasury_check: true,
            description: `Refund — instant withdrawal rejected by Finance${reason ? ` (${reason})` : ""}`, initiated_by: adminEmail },
        });
        if (!rErr) refunded += amt;
        else console.error("refund insert failed", rErr);
      }
      const { data: owner } = await supabase.from("employees").select("name, email, phone").or(`auth_user_id.eq.${iw.user_id},id.eq.${iw.user_id}`).maybeSingle();
      await supabase.from("audit_logs").insert({ action: "FINANCE_REJECT_INSTANT_WITHDRAWAL", table_name: "instant_withdrawals", record_id: iw.id, performed_by: adminEmp?.name || adminEmail, reason: reason || null, record_data: { amount: iw.amount, refunded } });
      if (owner?.email) {
        try {
          await supabase.functions.invoke("send-transactional-email", { body: {
            templateName: "general-notification", recipientEmail: owner.email, idempotencyKey: `iw-reject-${iw.id}`,
            templateData: { title: "Withdrawal not approved", message: `Dear ${owner.name}, your withdrawal of UGX ${Number(iw.amount).toLocaleString()} was rejected by Finance. Reason: ${reason || "Not specified"}. UGX ${refunded.toLocaleString()} has been returned to your wallet. Great Agro Coffee.` },
          } });
        } catch (_) { /* non-blocking */ }
      }
      return respond(true, { refunded });
    }

    if (action === "send_back") {
      if (!isFinance) return respond(false, { error: "Only Finance can send back" });
      const { data: upd } = await supabase.from("instant_withdrawals").update({ payout_status: "pending_approval", admin_approved_by: null, admin_approved_at: null })
        .eq("id", instant_withdrawal_id).eq("payout_status", "pending_finance").select("id");
      if (!upd?.length) return respond(false, { error: "Already processed" });
      return respond(true, {});
    }

    // Step 2 — Finance releases the money.
    if (!isFinance) return respond(false, { error: "Only Finance can release this payout" });

    // Atomic claim: only proceed if still pending_approval
    const { data: iw, error: fetchErr } = await supabase
      .from("instant_withdrawals")
      .select("*")
      .eq("id", instant_withdrawal_id)
      .maybeSingle();
    if (fetchErr || !iw) return respond(false, { error: "Record not found" });
    if (iw.payout_status !== "pending_finance") {
      return respond(false, { error: "Already processed" });
    }
    if (action !== "pay_cash" && iw.payment_provider !== "gosente") {
      return respond(false, { error: "Not a GosentePay withdrawal" });
    }

    // Fetch requester email for gosente
    const { data: reqEmp } = await supabase
      .from("employees").select("name, email")
      .or(`auth_user_id.eq.${iw.user_id},id.eq.${iw.user_id}`)
      .maybeSingle();

    // Self-approval guard
    if (reqEmp?.email && reqEmp.email === adminEmail) {
      return respond(false, { error: "You cannot release your own withdrawal" });
    }
    if (iw.admin_approved_by && [adminEmp?.name, adminEmail].includes(iw.admin_approved_by)) {
      return respond(false, { error: "You approved this as admin — another Finance officer must release it" });
    }

    const ref = iw.payout_ref || `INSTANT-WD-${iw.id}`;
    const amount = Number(iw.amount);
    const { data: secured, error: securedError } = await supabase.rpc("assert_instant_withdrawal_secured", {
      p_instant_id: iw.id,
      p_reference: ref,
    });
    if (securedError || !(secured as any)?.ok) {
      return respond(false, { error: securedError?.message || (secured as any)?.error || "Wallet principal and charge are not secured; no payout was sent" });
    }

    // Finance pays the employee in cash — record it, no provider call
    if (action === "pay_cash") {
      const voucher = String(reason || "").trim().slice(0, 80);
      const cashRef = `CASH-${voucher || iw.id.slice(0, 8)}`;
      const { data: upd } = await supabase.from("instant_withdrawals").update({
        payout_status: "success", payout_provider: "cash", payout_ref: cashRef,
        completed_at: new Date().toISOString(),
        finance_released_by: adminEmp?.name || adminEmail, finance_released_at: new Date().toISOString(), last_error: null,
      } as any).eq("id", iw.id).eq("payout_status", "pending_finance").select("id");
      if (!upd?.length) {
        // payout_provider column may not exist — retry without it
        const { data: upd2 } = await supabase.from("instant_withdrawals").update({
          payout_status: "success", payout_ref: cashRef, completed_at: new Date().toISOString(),
          finance_released_by: adminEmp?.name || adminEmail, finance_released_at: new Date().toISOString(), last_error: null,
        }).eq("id", iw.id).eq("payout_status", "pending_finance").select("id");
        if (!upd2?.length) return respond(false, { error: "Already processed" });
      }
      await supabase.from("audit_logs").insert({ action: "FINANCE_CASH_INSTANT_WITHDRAWAL", table_name: "instant_withdrawals", record_id: iw.id, performed_by: adminEmp?.name || adminEmail, reason: voucher || null, record_data: { amount: iw.amount, method: "cash" } });
      if (reqEmp?.email) {
        try {
          await supabase.functions.invoke("send-transactional-email", { body: {
            templateName: "general-notification", recipientEmail: reqEmp.email, idempotencyKey: `iw-cash-${iw.id}`,
            templateData: { title: "Withdrawal paid in cash", message: `Dear ${reqEmp.name || "there"}, your withdrawal of UGX ${Number(iw.amount).toLocaleString()} has been paid to you in cash by Finance (ref ${cashRef}). Great Agro Coffee.` },
          } });
        } catch (_) { /* non-blocking */ }
      }
      return respond(true, { success: true, ref: cashRef });
    }

    console.log(`[dispatch-gosente-instant] ref=${ref}`);
    let status = 0;
    let body: any = null;
    try {
      const result = await gosenteWithdraw({
        phone: iw.phone_number,
        amount,
        email: reqEmp?.email || adminEmail,
        reason: `Instant withdrawal ${ref}`.slice(0, 120),
        ref,
      });
      status = result.status;
      body = result.body;
    } catch (e) {
      const message = `Provider outcome is uncertain; the wallet hold remains secured. Do not retry. Reconcile ${ref}. ${(e as Error).message}`;
      await supabase.from("instant_withdrawals").update({ payout_status: "uncertain", last_error: message.slice(0, 300) }).eq("id", iw.id).eq("payout_status", "pending_finance");
      return respond(false, { payout_status: "uncertain", error: message });
    }

    const finalOutcome = interpretGosenteTxStatus(body);
    const success = isGosenteSuccess(status, body) && finalOutcome !== "failed";
    const inner = body?.data || body;
    const providerRef = body?.gateway_reference || inner?.ref || ref;
    const displayMsg = inner?.message || body?.message || (success ? "Payout accepted" : "Payout rejected");

    if (success) {
      // Acceptance is not final delivery. Keep the exact hold and let the
      // callback/poller settle or restore this same attempt later.
      await supabase.from("instant_withdrawals").update({
        payout_status: "sent",
        payout_ref: providerRef,
        completed_at: null,
        finance_released_by: adminEmp?.name || adminEmail,
        finance_released_at: new Date().toISOString(),
        last_error: null,
      }).eq("id", iw.id).eq("payout_status", "pending_finance").eq("payout_ref", ref);

      if (reqEmp?.email) {
        try {
          await supabase.functions.invoke("send-transactional-email", {
            body: {
              templateName: "instant-withdrawal-confirmation",
              recipientEmail: reqEmp.email,
              idempotencyKey: `iw-gp-approved-${iw.id}`,
              templateData: { employeeName: reqEmp.name || "there", amount, phone: iw.phone_number, ref: providerRef, status: "sent" },
            },
          });
        } catch (_) { /* non-blocking */ }
      }
      return respond(true, { success: true, payout_status: "sent", ref: providerRef, message: displayMsg });
    }

    const rejected = (status >= 400 && status < 500) || finalOutcome === "failed";
    if (rejected) {
      const { data: reconciled, error: reconcileError } = await supabase.rpc("reconcile_instant_withdrawal", {
        p_instant_id: iw.id,
        p_reference: ref,
        p_outcome: "failed",
        p_evidence: { status: "failed", reason: String(displayMsg).slice(0, 300), providerStatus: status },
      });
      if (reconcileError || !(reconciled as any)?.ok) {
        return respond(false, { error: `Provider rejected the payout but wallet restoration needs review: ${reconcileError?.message || "not confirmed"}` });
      }
      return respond(false, { payout_status: "failed", error: `GosentePay confirmed the payout failed; principal and charge were returned once. ${displayMsg}`, providerStatus: status });
    }

    const uncertainMessage = `Provider outcome is uncertain; the wallet hold remains secured. Do not retry. Reconcile ${ref}. ${displayMsg}`;
    await supabase.from("instant_withdrawals").update({ payout_status: "uncertain", last_error: uncertainMessage.slice(0, 300) }).eq("id", iw.id).eq("payout_status", "pending_finance").eq("payout_ref", ref);
    return respond(false, { payout_status: "uncertain", error: uncertainMessage, providerStatus: status });
  } catch (e) {
    console.error("[dispatch-gosente-instant] Unhandled:", e);
    return respond(false, { error: (e as Error).message || "Unknown error" });
  }
});