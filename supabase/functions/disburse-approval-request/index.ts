import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { treasuryReserve, treasuryRelease } from "../_shared/treasury.ts";
import { yoPayout, normalizePhone as yoNormalize } from "../_shared/yo-payments.ts";
import { gosenteWithdraw, isGosenteSuccess, interpretGosenteTxStatus, normalizePhone as gsNormalize } from "../_shared/gosentepay.ts";
import { requireInternalOrAdmin } from "../_shared/internal-auth.ts";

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
    if (token && token === svcKey) {
      actorEmail = "AUTO System approval";
    } else if (token) {
      const { data: userData } = await svc.auth.getUser(token);
      actorEmail = userData?.user?.email || "";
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
    if (!requestId || !["yo", "gosente", "cash"].includes(provider)) {
      return respond(false, { error: "request_id and a valid provider (yo | gosente | cash) are required" });
    }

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
    const phone: string = reqRow.disbursement_phone || details.recipient_phone || details.phone || "";
    if (provider !== "cash" && !/^256\d{9}$/.test(gsNormalize(phone))) {
      return respond(false, { error: "The approved request needs a valid saved recipient phone" });
    }

    // Lock the row so a second admin can't double-pay
    const payoutRef = `AR-${String(reqRow.id).slice(0, 8)}-${Date.now()}`;
    const { data: locked } = await svc
      .from("approval_requests")
      .update({
        payout_status: "processing",
        payout_provider: provider,
        payout_phone: phone || null,
        payout_attempted_at: new Date().toISOString(),
        payout_error: null,
        payment_method: provider === "cash" ? "cash" : "mobile_money",
      })
      .eq("id", requestId)
      .or("payout_status.is.null,payout_status.in.(pending,failed)")
      .select("id");
    if (!locked || locked.length === 0) return respond(false, { error: "Payout already in progress" });

    // Personal wallet withdrawals: take the money from the staff wallet exactly once.
    const isWalletWithdrawal = String(details.request_type || "").toLowerCase() === "withdrawal" ||
      /withdrawal request/i.test(String(reqRow.type || ""));
    const walletUserId: string = details.user_id || "";
    const walletRef = `WD-APPROVAL-${requestId}`;
    let serviceFee = 0;
    let walletDebited = false;
    const restoreWallet = async (): Promise<string | null> => {
      if (!walletDebited) return null;
      const { error } = await svc.from("ledger_entries").delete()
        .eq("reference", walletRef).eq("user_id", walletUserId).select("id");
      if (error) {
        console.error("[disburse-approval-request] Wallet restoration failed:", error);
        return `Wallet restoration failed: ${error.message}. Finance must resolve this before retrying.`;
      }
      walletDebited = false;
      return null;
    };
    if (isWalletWithdrawal) {
      const { data: fee, error: feeError } = await svc.rpc("withdrawal_service_charge", { p_amount: amount });
      if (feeError) {
        await svc.from("approval_requests").update({ payout_status: "failed", payout_error: "Could not calculate withdrawal charge" }).eq("id", requestId);
        return respond(false, { error: "Could not calculate withdrawal charge" });
      }
      serviceFee = Number(fee || 0);
      if (!walletUserId) {
        await svc.from("approval_requests").update({ payout_status: "failed", payout_error: "Withdrawal has no wallet owner" }).eq("id", requestId);
        return respond(false, { error: "Withdrawal has no wallet owner" });
      }
      const { data: existing, error: lookupErr } = await svc.from("ledger_entries").select("id").eq("reference", walletRef).maybeSingle();
      if (lookupErr) {
        await svc.from("approval_requests").update({ payout_status: "failed", payout_error: `Wallet lookup failed: ${lookupErr.message}` }).eq("id", requestId);
        return respond(false, { error: `Wallet lookup failed: ${lookupErr.message}` });
      }
      if (!existing) {
        const { error: debitErr } = await svc.from("ledger_entries").insert({
          user_id: walletUserId,
          entry_type: "WITHDRAWAL",
          amount: -amount,
          reference: walletRef,
          source_category: "WITHDRAWAL",
          metadata: { description: `Withdrawal released by Finance (${reqRow.details?.ref || requestId})`, approval_request_id: requestId, released_by: actorEmail, provider, ...(provider === "cash" ? { type: "cash_payout" } : {}) },
        });
        if (debitErr) {
          await svc.from("approval_requests").update({ payout_status: "failed", payout_error: `Wallet debit failed: ${debitErr.message}` }).eq("id", requestId);
          return respond(false, { error: `Wallet debit failed: ${debitErr.message}` });
        }
      }
      // A debit left by an earlier failed attempt must also be restored on failure.
      walletDebited = true;
    }

    let success = false;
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


    if (provider === "cash") {
      success = true;
      finalRef = `CASH-${payoutRef}`;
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
        else errorMessage = `GosentePay: ${JSON.stringify(gsBody).slice(0, 200)}`;
      } catch (e: any) {
        errorMessage = `GosentePay error: ${e?.message || e}`;
      }
    } else {
      try {
        const res = await yoPayout({
          phone: yoNormalize(phone),
          amount,
          narrative: `${reqRow.type}: ${reqRow.title}`.slice(0, 120),
          privateRef: payoutRef,
        });
        const pendingAuth = /StatusCode:\s*-22/.test(String(res.statusMessage || res.errorMessage || ""));
        if (res.success || pendingAuth) {
          // -22 = Yo accepted it and is waiting for authorisation in the Yo portal.
          // The money will leave once authorised, so keep the wallet debit and never resubmit.
          success = true;
          finalRef = res.transactionRef || payoutRef;
        } else {
          errorMessage = res.errorMessage || res.statusMessage || "Yo Payments rejected the transfer";
        }
      } catch (e: any) {
        errorMessage = `Yo Payments error: ${e?.message || e}`;
      }
    }

    if (!success && walletDebited) {
      // Undo the wallet debit so Finance can retry cleanly.
      const restoreError = await restoreWallet();
      if (restoreError) errorMessage = `${errorMessage}; ${restoreError}`;
    }

    if (!success && !isWalletWithdrawal) {
      await treasuryRelease({
        account: "operations",
        amount,
        reference: treasuryRef,
        description: `Payout failed — funds returned (${recipientName})`,
        performedBy: actorEmail,
      });
    }

    await svc.from("approval_requests").update({
      ...(isWalletWithdrawal ? { details: { ...details, service_fee: serviceFee, total_deducted: success ? amount + serviceFee : 0 } } : {}),
      payout_status: success ? (provider === "cash" ? "cash_disbursed" : "sent") : "failed",
      payout_ref: success ? finalRef : null,
      payout_error: success ? null : errorMessage,
      payout_completed_at: success ? new Date().toISOString() : null,
    }).eq("id", requestId);

    // Notify the recipient by SMS, distinguishing principal from the charge.
    const chargeNote = isWalletWithdrawal && success ? ` Service charge UGX ${serviceFee.toLocaleString()}; total wallet deduction UGX ${(amount + serviceFee).toLocaleString()}.` : "";
    if (phone) {
      const msg = success
        ? provider === "cash"
          ? `Dear ${recipientName}, your ${reqRow.type} of UGX ${amount.toLocaleString()} has been released by Finance as CASH. Please collect it from the office. Ref: ${finalRef}. YEDA Coffee Company Limited.`
          : `Dear ${recipientName}, your ${reqRow.type} of UGX ${amount.toLocaleString()} has been released by Finance to your Mobile Money ${phone} via ${provider === "gosente" ? "GosentePay" : "Yo Payments"}. Ref: ${finalRef}. YEDA Coffee Company Limited.`
        : `Dear ${recipientName}, your approved ${reqRow.type} of UGX ${amount.toLocaleString()} could not be sent (${errorMessage.slice(0, 60)}). Finance will retry shortly. YEDA Coffee Company Limited.`;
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

    if (!success) return respond(false, { error: errorMessage, payout_status: "failed" });
    return respond(true, { payout_status: provider === "cash" ? "cash_disbursed" : "sent", payout_ref: finalRef, phone, service_fee: serviceFee, total_deducted: isWalletWithdrawal ? amount + serviceFee : 0 });
  } catch (e: any) {
    console.error("[disburse-approval-request] error:", e);
    return respond(false, { error: e?.message || String(e) });
  }
});