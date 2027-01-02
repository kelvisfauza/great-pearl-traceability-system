import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { treasuryReserve, treasuryRelease } from "../_shared/treasury.ts";
import { yoPayout, normalizePhone as yoNormalize } from "../_shared/yo-payments.ts";
import { gosenteWithdraw, isGosenteSuccess, interpretGosenteTxStatus, normalizePhone as gsNormalize } from "../_shared/gosentepay.ts";
import { requireInternalOrAdmin } from "../_shared/internal-auth.ts";
import { readAutomationControls } from "../_shared/automation-controls.ts";
import { isCompanySideRefusal, pickYoApprover, switchWait, SWITCH_WAIT_HOURS, type Approver } from "../_shared/finance-switch.ts";
import { cashSourceOf, cashSourceProblem, cashSourceWords } from "../_shared/cash-source.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function respond(ok: boolean, payload: Record<string, unknown>) {
  return new Response(JSON.stringify({ ok, ...payload }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  { const __deny = await requireInternalOrAdmin(req, corsHeaders); if (__deny) return __deny; }

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const svcKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const svc = createClient(url, svcKey);
    const body = await req.json().catch(() => ({}));

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    let actorEmail = "";
    // Only a person signed in with their own account may change the number money goes to.
    let signedInStaff = false;
    if (token && token === svcKey) {
      actorEmail = "AUTO System approval";
    } else if (token) {
      const { data: userData } = await svc.auth.getUser(token);
      actorEmail = userData?.user?.email || "";
      signedInStaff = !!actorEmail;
    }
    if (!actorEmail) {
      // Fallback: verify the caller is a real admin/finance staff member by email
      const claimed = String(body?.actor_email || "").toLowerCase().trim();
      if (!claimed) return respond(false, { error: "Invalid session — please sign in again" });
      const { data: emp } = await svc
        .from("employees")
        .select("email, role, disabled")
        .ilike("email", claimed)
        .maybeSingle();
      const role = String(emp?.role || "").toLowerCase();
      const allowed = !!emp && emp.disabled !== true &&
        (role.includes("admin") || role.includes("finance") || role.includes("manager"));
      if (!allowed) return respond(false, { error: "Not authorised to release payments" });
      actorEmail = emp?.email || "";
    }

    const requestId: string = body?.request_id;
    const provider: string = body?.provider; // 'yo' | 'gosente' | 'cash'
    // The system's own retry of a payout the payment company refused (finance switch).
    const isRetry = token === svcKey && body?.retry === true;
    if (!requestId || !["yo", "gosente", "cash", "bank"].includes(provider)) {
      return respond(false, { error: "request_id and a valid provider (yo | gosente | cash | bank) are required" });
    }
    // Where the cash for a cash payment came from. Older screens send nothing; it is then recorded in Treasury later.
    const cashProblem = cashSourceProblem(provider, body?.cash_source);
    if (cashProblem) return respond(false, { error: cashProblem });
    const cashSource = cashSourceOf(provider, body?.cash_source);

    const { data: reqRow } = await svc
      .from("approval_requests").select("*").eq("id", requestId).maybeSingle();
    if (!reqRow) return respond(false, { error: "Request not found" });
    if (String(reqRow.status).toLowerCase() !== "approved") {
      return respond(false, { error: "Request is not fully approved yet" });
    }
    if (["processing", "sent", "cash_disbursed"].includes(String(reqRow.payout_status || ""))) {
      return respond(false, { error: `Payout already ${reqRow.payout_status}` });
    }

    const { data: pp } = await svc.from("partial_payments").select("paid_amount, balance")
      .eq("source_type", "expense").eq("source_id", requestId).maybeSingle();
    if (pp && Number(pp.paid_amount) > 0) {
      return respond(false, { error: `UGX ${Number(pp.paid_amount).toLocaleString()} was already part-paid. Use "Pay balance" to pay the remaining UGX ${Number(pp.balance).toLocaleString()}.` });
    }
    const amount = Number(reqRow.amount) || 0;
    if (amount <= 0) return respond(false, { error: "Invalid amount" });

    const details = (reqRow.details || {}) as Record<string, any>;
    const recipientName: string =
      details.recipient_name || details.employee_name || reqRow.requestedby_name || "Recipient";
    // Payment recipients were captured on the approved request, not on release.
    let phone: string = reqRow.disbursement_phone || details.recipient_phone || details.phone || "";
    // Finance may type or change the number before paying (owner's decision, 26 Dec 2026); the change is
    // saved on the request and recorded with their name.
    const typedPhone = gsNormalize(String(body?.phone || ""));
    if (signedInStaff && !["cash", "bank"].includes(provider) && /^256\d{9}$/.test(typedPhone) && typedPhone !== gsNormalize(phone)) {
      const { error: numberError } = await svc.from("approval_requests").update({ disbursement_phone: typedPhone }).eq("id", requestId);
      if (numberError) return respond(false, { error: "The new payment number could not be saved; nothing was sent" });
      await svc.from("audit_logs").insert({
        action: "PAYMENT_NUMBER_CHANGED", table_name: "approval_requests", record_id: requestId, performed_by: actorEmail, department: "Finance",
        reason: `Payment number changed from ${phone || "none"} to ${typedPhone} at release`, record_data: { from: phone || null, to: typedPhone },
      } as any).then(() => {}, () => {});
      phone = typedPhone;
    }
    if (!["cash", "bank"].includes(provider) && !/^256\d{9}$/.test(gsNormalize(phone))) {
      return respond(false, { error: "The approved request needs a valid saved recipient phone" });
    }

    // Every attempt gets its own provider reference and its own principal + fee.
    // For wallet withdrawals the database saves both before returning permission
    // to call the provider, so an old failure can never refund this new attempt.
    const payoutRef = `AR-${String(reqRow.id).slice(0, 8)}-${Date.now()}`;
    const isWalletWithdrawal = String(details.request_type || "").toLowerCase() === "withdrawal" ||
      /withdrawal request/i.test(String(reqRow.type || ""));
    let walletRef = "";
    let serviceFee = 0;
    let walletDebited = false;

    if (isWalletWithdrawal) {
      const { data: prepared, error: prepareError } = await svc.rpc("prepare_approval_withdrawal", {
        p_request_id: requestId,
        p_provider: provider,
        p_provider_reference: payoutRef,
        p_phone: phone,
        p_actor_email: actorEmail,
      });
      if (prepareError || !(prepared as any)?.ok) {
        return respond(false, { error: prepareError?.message || (prepared as any)?.error || "Wallet funds could not be secured; no provider request was sent" });
      }
      walletRef = String((prepared as any).ledger_reference);
      serviceFee = Number((prepared as any).service_fee || 0);
      walletDebited = true;
    } else {
      const { data: locked } = await svc
        .from("approval_requests")
        .update({
          payout_status: "processing",
          payout_provider: provider,
          payout_ref: payoutRef,
          payout_phone: phone || null,
          payout_attempted_at: new Date().toISOString(),
          payout_error: null,
          payment_method: provider === "cash" ? "cash" : provider === "bank" ? "bank" : "mobile_money",
        })
        .eq("id", requestId)
        .or("payout_status.is.null,payout_status.in.(pending,failed)")
        .select("id");
      if (!locked || locked.length === 0) return respond(false, { error: "Payout already in progress" });
    }

    const restoreWallet = async (): Promise<string | null> => {
      if (!walletDebited) return null;
      const { data, error } = await svc.rpc("release_secured_wallet_withdrawal", {
        p_ledger_reference: walletRef,
        p_reason: "Confirmed unsuccessful provider attempt; no payout was resent",
      });
      if (error || !(data as any)?.ok) {
        const message = error?.message || (data as any)?.error || "release was not confirmed";
        console.error("[disburse-approval-request] Wallet restoration failed:", message);
        return `Wallet restoration failed: ${message}. Finance must resolve this before retrying.`;
      }
      walletDebited = false;
      return null;
    };

    let success = false;
    let uncertain = false;
    let yoPendingAuth = false;
    let finalRef = payoutRef;
    let errorMessage = "";

    // Treasury pool: the money must come out of Operations before it is released
    const treasuryRef = `AR-${requestId}`;
    // Wallet withdrawals already leave the system through the staff-wallet debit
    // above; drawing Operations too would count the same money leaving twice.
    const reservedTreasury = isWalletWithdrawal ? { ok: true as const, error: undefined } : await treasuryReserve({
      account: "operations",
      amount,
      reference: treasuryRef,
      description: `${reqRow.type}: ${reqRow.title}`,
      email: reqRow.requestedby || null,
      name: recipientName,
      performedBy: actorEmail,
      metadata: { approval_request_id: requestId },
    });
    if (!reservedTreasury.ok) {
      const restoreError = await restoreWallet();
      const failure = [reservedTreasury.error || "Operations account cannot cover this payment", restoreError].filter(Boolean).join("; ");
      await svc.from("approval_requests").update({
        payout_status: "failed",
        payout_error: failure,
      }).eq("id", requestId);
      return respond(false, { error: failure, payout_status: "failed" });
    }


    if (provider === "cash" || provider === "bank") {
      success = true;
      finalRef = `${provider.toUpperCase()}-${payoutRef}`;
    } else if (!phone) {
      errorMessage = "Recipient phone number is required for mobile money";
    } else if (provider === "gosente") {
      try {
        const { status, body: gsBody } = await gosenteWithdraw({
          phone: gsNormalize(phone),
          amount,
          email: reqRow.requestedby || actorEmail,
          reason: `${reqRow.type}: ${reqRow.title}`.slice(0, 120),
          ref: payoutRef,
        });
        if (isGosenteSuccess(status, gsBody) && interpretGosenteTxStatus(gsBody) !== "failed") success = true;
        else {
          uncertain = status >= 500 || status < 200;
          errorMessage = `GosentePay: ${JSON.stringify(gsBody).slice(0, 200)}`;
        }
      } catch (e: any) {
        uncertain = true;
        errorMessage = `GosentePay outcome is uncertain: ${e?.message || e}. Do not retry; reconcile reference ${payoutRef}.`;
      }
    } else {
      try {
        const res = await yoPayout({
          phone: yoNormalize(phone),
          amount,
          narrative: `${reqRow.type}: ${reqRow.title}`.slice(0, 120),
          privateRef: payoutRef,
          unclear: "throw",
        });
        const pendingAuth = /StatusCode:\s*-22/.test(String(res.statusMessage || res.errorMessage || ""));
        if (res.success || pendingAuth) {
          // -22 = Yo accepted it and is waiting for authorisation in the Yo portal.
          // The money will leave once authorised, so keep the wallet debit and never resubmit.
          success = true;
          yoPendingAuth = pendingAuth;
          finalRef = res.transactionRef || payoutRef;
        } else {
          errorMessage = res.errorMessage || res.statusMessage || "Yo Payments rejected the transfer";
        }
      } catch (e: any) {
        uncertain = true;
        errorMessage = `Yo Payments outcome is uncertain: ${e?.message || e}. Do not retry; reconcile reference ${payoutRef}.`;
      }
    }

    if (!success && !uncertain && walletDebited) {
      // Undo the wallet debit so Finance can retry cleanly.
      const restoreError = await restoreWallet();
      if (restoreError) errorMessage = `${errorMessage}; ${restoreError}`;
    }

    if (!success && !uncertain && !isWalletWithdrawal) {
      await treasuryRelease({
        account: "operations",
        amount,
        reference: treasuryRef,
        description: `Payout failed — funds returned (${recipientName})`,
        performedBy: actorEmail,
      });
    }

    const restorationPending = isWalletWithdrawal && !success && !uncertain && walletDebited;
    const finalStatus = success ? (provider === "cash" ? "cash_disbursed" : "sent") : uncertain ? "uncertain" : "failed";

    // Finance switch: a mobile money withdrawal refused for a reason on the company's side (no money on the
    // payout account, address not allowed) waits up to 12 hours and is retried; meanwhile the database refuses
    // new withdrawal requests. Only a confirmed refusal whose wallet money is already back waits. An unclear
    // answer never does, and it is never retried.
    const priorSwitch = (details.finance_switch || null) as Record<string, unknown> | null;
    const wasWaiting = priorSwitch?.state === "waiting";
    let nextSwitch: Record<string, unknown> | null = priorSwitch;
    let pausedNow = false;
    if (isWalletWithdrawal && ["gosente", "yo"].includes(provider)) {
      if (success) {
        if (wasWaiting) nextSwitch = { ...priorSwitch, state: "cleared", cleared_at: new Date().toISOString() };
      } else if (uncertain) {
        if (wasWaiting) nextSwitch = { ...priorSwitch, state: "unclear", cleared_at: new Date().toISOString() };
      } else if (!restorationPending && isCompanySideRefusal(errorMessage) && (wasWaiting || (await readAutomationControls(svc)).financeSwitch)) {
        nextSwitch = switchWait(priorSwitch, provider, errorMessage, Date.now()) as unknown as Record<string, unknown>;
        pausedNow = !wasWaiting;
      } else if (wasWaiting) {
        nextSwitch = { ...priorSwitch, state: "stopped", cleared_at: new Date().toISOString() };
      }
    }

    // Yo accepted the payment and waits for approval on its website: choose one administrator to approve it.
    let yoApprover: Approver | null = null;
    if (yoPendingAuth) {
      try {
        const [{ data: admins }, { data: asked }] = await Promise.all([
          svc.from("employees").select("email, name, phone").in("role", ["Admin", "Administrator", "Super Admin", "Managing Director"]).eq("status", "Active").or("disabled.is.null,disabled.eq.false"),
          svc.from("audit_logs").select("record_data").eq("action", "YO_APPROVAL_REQUESTED").order("created_at", { ascending: false }).limit(40),
        ]);
        // Settings may name who approves on Yo Payments; a named person must still be an active administrator.
        const named = (await readAutomationControls(svc)).yoApprovers;
        const able = named.length ? (admins || []).filter((a: any) => named.includes(String(a.email || "").toLowerCase())) : admins || [];
        yoApprover = pickYoApprover(able, (asked || []).map((a: any) => String(a.record_data?.sent_to_email || "")), reqRow.requestedby);
      } catch (e) {
        console.error("[disburse-approval-request] approver pick failed:", e);
      }
    }
    const yoApproval = yoPendingAuth
      ? { sent_to_name: yoApprover?.name || null, sent_to_email: yoApprover?.email || null, sent_at: new Date().toISOString(), reference: finalRef }
      : null;
    const nextDetails: Record<string, unknown> = {
      ...details,
      ...(isWalletWithdrawal ? { payout_verification: null, active_payout_reference: payoutRef, wallet_ledger_reference: walletRef, service_fee: serviceFee, wallet_restoration_pending: restorationPending, total_deducted: success || uncertain || restorationPending ? amount + serviceFee : 0 } : {}),
      ...(nextSwitch ? { finance_switch: nextSwitch } : {}),
      // A new attempt replaces any earlier Yo approval note.
      yo_approval: yoApproval,
      ...(cashSource && success ? { cash_source: cashSource, cash_source_by: actorEmail } : {}),
    };
    const { data: finalRows, error: finalWriteError } = await svc.from("approval_requests").update({
      ...(isWalletWithdrawal || yoApproval || (cashSource && success) ? { details: nextDetails } : {}),
      payout_status: finalStatus,
      payout_ref: success ? finalRef : uncertain || restorationPending ? payoutRef : null,
      payout_error: success ? null : errorMessage,
      payout_completed_at: success ? new Date().toISOString() : null,
    }).eq("id", requestId).eq("payout_ref", payoutRef).eq("payout_status", "processing").select("id");
    if (finalWriteError) throw new Error(`Payout state could not be saved: ${finalWriteError.message}`);
    if (!finalRows?.length) {
      const { data: current } = await svc.from("approval_requests").select("payout_status,payout_ref,payout_error").eq("id", requestId).maybeSingle();
      if (current?.payout_status === "sent" || current?.payout_status === "cash_disbursed") {
        return respond(true, { payout_status: current.payout_status, payout_ref: current.payout_ref, phone, service_fee: serviceFee, total_deducted: isWalletWithdrawal ? amount + serviceFee : 0 });
      }
      return respond(false, { error: current?.payout_error || "The payout was reconciled before release completed; do not retry it.", payout_status: current?.payout_status || "uncertain" });
    }

    // Cash handed over: record where the cash came from. Bank money reduces Cash at Bank now; office cash changes
    // no balance. Only a wallet [REDACTED]al has a cash entry in Treasury; other requests keep the answer on the request.
    let cashNote: string | null = null;
    if (cashSource && success) {
      try {
        if (isWalletWithdrawal) {
          const { data: recorded, error: recordError } = await svc.rpc("treasury_cash_source_at_payout", { p_reference: walletRef, p_source: cashSource, p_by: actorEmail });
          if (recordError || !(recorded as any)?.ok) {
            cashNote = "The cash source could not be recorded. Record it in Treasury, under What makes up the difference.";
            console.error("[disburse-approval-request] cash source not recorded:", recordError?.message || (recorded as any)?.error);
          } else {
            cashNote = cashSource === "bank" ? "Cash at Bank was reduced by this payout." : "Recorded as office cash; no balance changed.";
          }
        } else {
          await svc.from("audit_logs").insert({
            action: "confirm_cash_payment_channel", table_name: "approval_requests", record_id: requestId, performed_by: actorEmail, department: "Finance",
            reason: `Cash payment came from ${cashSourceWords(cashSource)}`, record_data: { amount, reference: finalRef, cash_source: cashSource },
          } as any);
          cashNote = `Recorded as paid from ${cashSourceWords(cashSource)}.`;
        }
      } catch (e) {
        cashNote = "The cash source could not be recorded. Record it in Treasury, under What makes up the difference.";
        console.error("[disburse-approval-request] cash source failed:", e);
      }
    }

    // Notify the recipient by SMS, distinguishing principal from the charge.
    const chargeNote = isWalletWithdrawal && success ? ` Service charge UGX ${serviceFee.toLocaleString()}; total wallet deduction UGX ${(amount + serviceFee).toLocaleString()}.` : "";
    const waitingNow = nextSwitch?.state === "waiting";
    if (phone && !uncertain && !(isRetry && !success)) {
      const msg = waitingNow
        ? `Dear ${recipientName}, your approved ${reqRow.type} of UGX ${amount.toLocaleString()} could not be sent yet. It will be sent automatically as soon as possible; if not sent within ${SWITCH_WAIT_HOURS} hours it is cancelled and the money stays in your wallet. YEDA Coffee Company Limited.`
        : success && yoPendingAuth
        ? `Dear ${recipientName}, your ${reqRow.type} of UGX ${amount.toLocaleString()} has been approved and is being released to your Mobile Money ${phone}. You will receive it shortly. Ref: ${finalRef}. YEDA Coffee Company Limited.`
        : success
        ? provider === "cash" || provider === "bank"
          ? `Dear ${recipientName}, your ${reqRow.type} of UGX ${amount.toLocaleString()} has been released by Finance as ${provider.toUpperCase()}. Ref: ${finalRef}. YEDA Coffee Company Limited.`
          : `Dear ${recipientName}, your ${reqRow.type} of UGX ${amount.toLocaleString()} has been released by Finance to your Mobile Money ${phone}. Ref: ${finalRef}. YEDA Coffee Company Limited.`
        : `Dear ${recipientName}, your approved ${reqRow.type} of UGX ${amount.toLocaleString()} could not be sent (${errorMessage.slice(0, 60)}). Finance will review the confirmed failure before any retry. YEDA Coffee Company Limited.`;
      try {
        await svc.functions.invoke("send-sms", {
          body: {
            phone,
            message: msg + chargeNote,
            userName: recipientName,
            messageType: "disbursement",
            requestId,
            triggeredBy: actorEmail,
          },
        });
      } catch (e) {
        console.error("[disburse-approval-request] SMS error:", e);
      }
    }

    const staffText = async (to: string | null | undefined, userName: string, message: string) => {
      if (!to) return;
      try {
        await svc.functions.invoke("send-sms", { body: { phone: to, message, userName, messageType: "treasury_alert", department: "Finance", requestId, triggeredBy: actorEmail } });
      } catch (e) {
        console.error("[disburse-approval-request] staff SMS error:", e);
      }
    };
    if (yoApproval) {
      await svc.from("audit_logs").insert({
        action: "YO_APPROVAL_REQUESTED", table_name: "approval_requests", record_id: requestId, performed_by: actorEmail, department: "Finance",
        reason: yoApprover ? `Approval on Yo Payments sent to ${yoApprover.name}` : "Payment waits for approval on Yo Payments; no administrator with a phone number could be chosen",
        record_data: { ...yoApproval, amount, recipient: recipientName },
      } as any).then(() => {}, () => {});
      if (yoApprover) {
        await staffText(yoApprover.phone, yoApprover.name, `Dear ${yoApprover.name}, a payment is waiting for your approval on Yo Payments: UGX ${amount.toLocaleString()} to ${recipientName} (${phone}). Ref: ${finalRef}. Please sign in to Yo Payments and approve it. Great Agro Coffee.`);
      }
    }
    if (pausedNow || (wasWaiting && success)) {
      const { data: owner } = await svc.from("employees").select("name, phone").ilike("email", "fauzakusa@greatpearlcoffee.com").maybeSingle();
      await staffText((owner as any)?.phone, (owner as any)?.name || "Admin", pausedNow
        ? `Withdrawals are paused: ${recipientName}'s payout of UGX ${amount.toLocaleString()} was refused by ${provider === "yo" ? "Yo Payments" : "GosentePay"} (${errorMessage.slice(0, 70)}). The system retries it and refuses new requests until it is paid or ${SWITCH_WAIT_HOURS} hours pass.`
        : `Withdrawals are open again: ${recipientName}'s payout of UGX ${amount.toLocaleString()} has been sent.`);
    }

    if (!success) return respond(false, { error: errorMessage, payout_status: finalStatus, payout_ref: uncertain || restorationPending ? payoutRef : null, wallet_restoration_pending: restorationPending, finance_switch_waiting: waitingNow });
    return respond(true, { payout_status: finalStatus, payout_ref: finalRef, phone, service_fee: serviceFee, total_deducted: isWalletWithdrawal ? amount + serviceFee : 0, yo_approval: yoApproval, cash_note: cashNote });
  } catch (e: any) {
    console.error("[disburse-approval-request] error:", e);
    return respond(false, { error: e?.message || String(e) });
  }
});