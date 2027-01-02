import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { resolveYoTransactionStatus } from "../_shared/yo-status.ts";
import { gosenteStatus, interpretGosenteTxStatus, reverseGosentePayout } from "../_shared/gosentepay.ts";
import { treasuryRelease } from "../_shared/treasury.ts";
import { requireInternalOrAdmin } from "../_shared/internal-auth.ts";
import { reconcileApprovalWithdrawal } from "./approval-withdrawals.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  { const __deny = await requireInternalOrAdmin(req, corsHeaders); if (__deny) return __deny; }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const username = Deno.env.get("YO_API_USERNAME");
    const password = Deno.env.get("YO_API_PASSWORD");

    if (!username || !password) {
      console.error("[Payout Poller] Yo API credentials not configured");
    }

    let totalChecked = 0;
    let totalCompleted = 0;
    let totalFailed = 0;

    // ─── Check Meal Disbursements ───
    const { data: pendingMeals } = await supabase
      .from("meal_disbursements")
      .select("*")
      .eq("yo_status", "pending_approval")
      .order("created_at", { ascending: true });

    if (username && password && pendingMeals && pendingMeals.length > 0) {
      console.log(`[Payout Poller] Checking ${pendingMeals.length} pending meal disbursements`);

      for (const record of pendingMeals) {
        totalChecked++;
        const refs = [record.yo_reference].filter(Boolean);
        const result = await resolveYoTransactionStatus(username, password, refs);
        console.log(`[Payout Poller] Meal ${record.id} (${record.yo_reference}): ${result.resolvedStatus}`);

        if (result.resolvedStatus === "completed") {
          const { data: updated } = await supabase
            .from("meal_disbursements")
            .update({ yo_status: "success", updated_at: new Date().toISOString() })
            .eq("id", record.id)
            .eq("yo_status", "pending_approval")
            .select("id");

          if (updated && updated.length > 0) {
            totalCompleted++;
            // Send SMS to receiver
            await sendReceiverSms(supabase, {
              phone: record.receiver_phone,
              name: record.receiver_name,
              amount: record.total_amount,
              type: "meal",
              description: record.description,
              ref: record.yo_reference,
            });
          }
        } else if (result.resolvedStatus === "failed") {
          const { data: updated } = await supabase
            .from("meal_disbursements")
            .update({ yo_status: "failed", updated_at: new Date().toISOString() })
            .eq("id", record.id)
            .eq("yo_status", "pending_approval")
            .select("id");

          if (updated && updated.length > 0) totalFailed++;
        } else {
          // Auto-expire after 24h
          const hoursOld = (Date.now() - new Date(record.created_at).getTime()) / (1000 * 60 * 60);
          if (hoursOld > 24) {
            await supabase
              .from("meal_disbursements")
              .update({ yo_status: "failed", updated_at: new Date().toISOString() })
              .eq("id", record.id)
              .eq("yo_status", "pending_approval");
            totalFailed++;
            console.log(`[Payout Poller] Meal ${record.yo_reference} auto-expired after 24h`);
          }
        }
      }
    }

    // ─── Check Service Provider Payments ───
    const { data: pendingSP } = await supabase
      .from("service_provider_payments")
      .select("*")
      .eq("yo_status", "pending_approval")
      .order("created_at", { ascending: true });

    if (username && password && pendingSP && pendingSP.length > 0) {
      console.log(`[Payout Poller] Checking ${pendingSP.length} pending service provider payments`);

      for (const record of pendingSP) {
        totalChecked++;
        const refs = [record.yo_reference].filter(Boolean);
        const result = await resolveYoTransactionStatus(username, password, refs);
        console.log(`[Payout Poller] SP ${record.id} (${record.yo_reference}): ${result.resolvedStatus}`);

        if (result.resolvedStatus === "completed") {
          const { data: updated } = await supabase
            .from("service_provider_payments")
            .update({ yo_status: "success", updated_at: new Date().toISOString() })
            .eq("id", record.id)
            .eq("yo_status", "pending_approval")
            .select("id");

          if (updated && updated.length > 0) {
            totalCompleted++;
            // Send SMS to receiver
            await sendReceiverSms(supabase, {
              phone: record.receiver_phone,
              name: record.receiver_name,
              amount: record.total_amount,
              type: "service",
              description: record.service_description,
              ref: record.yo_reference,
            });
          }
        } else if (result.resolvedStatus === "failed") {
          const { data: updated } = await supabase
            .from("service_provider_payments")
            .update({ yo_status: "failed", updated_at: new Date().toISOString() })
            .eq("id", record.id)
            .eq("yo_status", "pending_approval")
            .select("id");

          if (updated && updated.length > 0) totalFailed++;
        } else {
          const hoursOld = (Date.now() - new Date(record.created_at).getTime()) / (1000 * 60 * 60);
          if (hoursOld > 24) {
            await supabase
              .from("service_provider_payments")
              .update({ yo_status: "failed", updated_at: new Date().toISOString() })
              .eq("id", record.id)
              .eq("yo_status", "pending_approval");
            totalFailed++;
            console.log(`[Payout Poller] SP ${record.yo_reference} auto-expired after 24h`);
          }
        }
      }
    }

    const verifyCutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    // ─── Re-verify GosentePay meal disbursements marked "success" ───
    // GosentePay's initial "accepted" response is treated as success, but the
    // payout can still bounce afterwards. Re-check recent ones so a bounced
    // payment is marked failed and the treasury hold is returned.
    // Acceptance is not delivery. Settle saved staff withdrawals against the
    // provider's final outcome, restoring principal + fee atomically on failure.
    const { data: withdrawals, error: withdrawalReadError } = await supabase
      .from("approval_requests")
      .select("id, amount, payout_ref")
      .eq("payout_provider", "gosente")
      .in("payout_status", ["sent", "processing", "uncertain"])
      .or("type.eq.Withdrawal Request,details->>request_type.eq.withdrawal")
      .not("payout_ref", "is", null)
      .or("details->payout_verification->>status.is.null,details->payout_verification->>status.neq.successful")
      .order("payout_attempted_at", { ascending: true })
      .limit(100);
    if (withdrawalReadError) throw new Error("Could not read withdrawals awaiting provider confirmation");
    for (const withdrawal of withdrawals || []) {
      try {
        totalChecked++;
        const result = await reconcileApprovalWithdrawal(supabase, withdrawal, await gosenteStatus(withdrawal.payout_ref));
        if (result.changed && result.outcome === "failed") totalFailed++;
        if (result.changed && result.outcome === "successful") totalCompleted++;
      } catch (error) {
        console.error("[Payout Poller] Withdrawal confirmation/recovery failed", withdrawal.id, error);
      }
    }
    // Payments Yo accepted and an administrator must approve on Yo Payments: note when Yo reports them
    // completed, so the person's tracker stops saying "sent for approval". Read-only towards Yo; a "failed"
    // answer is only noted here, and returning the money stays with the confirmed-failure reconciliation.
    const yoCheckBefore = new Date(Date.now() - 3 * 60 * 1000).toISOString();
    const { data: yoWaiting } = await supabase
      .from("approval_requests")
      .select("id, payout_ref, details")
      .eq("payout_provider", "yo").eq("payout_status", "sent")
      .not("details->yo_approval->>sent_at", "is", null)
      .is("details->yo_approval->>confirmed_at", null)
      .is("details->yo_approval->>provider_status", null)
      .gte("payout_attempted_at", verifyCutoff)
      .or(`details->yo_approval->>checked_at.is.null,details->yo_approval->>checked_at.lt.${yoCheckBefore}`)
      .order("payout_attempted_at", { ascending: true })
      .limit(3);
    for (const row of yoWaiting || []) {
      try {
        totalChecked++;
        const note = ((row.details || {}) as Record<string, any>).yo_approval || {};
        const result = await resolveYoTransactionStatus(username!, password!, [note.reference, row.payout_ref]);
        const now = new Date().toISOString();
        const next = result.resolvedStatus === "completed" ? { ...note, checked_at: now, confirmed_at: now }
          : result.resolvedStatus === "failed" ? { ...note, checked_at: now, provider_status: "failed", provider_message: String(result.statusMessage || "").slice(0, 200) }
          : { ...note, checked_at: now };
        await supabase.from("approval_requests").update({ details: { ...(row.details as Record<string, any>), yo_approval: next } }).eq("id", row.id).eq("payout_status", "sent");
        if (result.resolvedStatus === "completed") totalCompleted++;
      } catch (error) {
        console.error("[Payout Poller] Yo approval check failed", row.id, error);
      }
    }
    const { data: gosenteMeals } = await supabase
      .from("meal_disbursements")
      .select("*")
      .eq("yo_status", "success")
      .like("yo_reference", "GSP-%")
      .gte("created_at", verifyCutoff)
      .order("created_at", { ascending: true });

    if (gosenteMeals && gosenteMeals.length > 0) {
      console.log(`[Payout Poller] Re-verifying ${gosenteMeals.length} GosentePay meal disbursements`);
      for (const record of gosenteMeals) {
        try {
          totalChecked++;
          const { body } = await gosenteStatus(record.yo_reference);
          const outcome = interpretGosenteTxStatus(body);
          console.log(`[Payout Poller] Gosente meal ${record.id} (${record.yo_reference}): ${outcome}`);
          if (outcome === "failed") {
            const { data: updated } = await supabase
              .from("meal_disbursements")
              .update({
                yo_status: "failed",
                yo_raw_response: `GosentePay payout bounced after acceptance. Raw: ${JSON.stringify(body)}`,
                updated_at: new Date().toISOString(),
              })
              .eq("id", record.id)
              .eq("yo_status", "success")
              .select("id");
            if (updated && updated.length > 0) {
              totalFailed++;
              // Return the treasury hold — reference differs by origin function;
              // the non-matching one is a harmless no-op (nothing_to_reverse).
              for (const ref of [`PSR-${record.id}`, `MEAL-${record.id}`]) {
                await treasuryRelease({
                  account: "operations",
                  amount: Number(record.total_amount || record.amount),
                  reference: ref,
                  description: `Meal payment to ${record.receiver_name || record.receiver_phone} bounced — funds returned`,
                });
              }
            }
          }
        } catch (e) {
          console.error(`[Payout Poller] Gosente re-verify error for ${record.id}:`, e);
        }
      }
    }

    if (totalChecked === 0) {
      console.log("[Payout Poller] No pending payouts to check");
    }

    // Every GosentePay payout recorded against the tracked balance in the last
    // 48h is re-checked; any that bounced has its amount + fee put back, so the
    // tracked balance keeps matching the real GosentePay wallet.
    try {
      const { data: deductions } = await supabase
        .from("gosentepay_balance_log")
        .select("reference")
        .eq("change_type", "payout_deduction")
        .gte("created_at", verifyCutoff)
        .not("reference", "is", null);
      const refs = [...new Set((deductions || []).map((d: any) => d.reference))];
      if (refs.length) {
        const { data: reversed } = await supabase
          .from("gosentepay_balance_log")
          .select("reference")
          .eq("change_type", "payout_reversal")
          .in("reference", refs);
        const done = new Set((reversed || []).map((r: any) => r.reference));
        for (const ref of refs.filter((r) => !done.has(r))) {
          try {
            const { body } = await gosenteStatus(ref);
            if (interpretGosenteTxStatus(body) === "failed") {
              await reverseGosentePayout(ref, "GosentePay payout bounced");
              console.log(`[Payout Poller] GosentePay ${ref} bounced — balance restored`);
            }
          } catch (e) {
            console.error(`[Payout Poller] GosentePay balance check ${ref} failed`, e);
          }
        }
      }
    } catch (e) {
      console.error("[Payout Poller] GosentePay balance sweep failed", e);
    }

    const summary = { checked: totalChecked, completed: totalCompleted, failed: totalFailed };
    console.log("[Payout Poller] Summary:", summary);

    return new Response(JSON.stringify(summary), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[Payout Poller] Error:", error);
    return new Response(JSON.stringify({ error: "Poller failed" }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

/**
 * Send SMS notification to the payment receiver
 */
async function sendReceiverSms(
  supabase: any,
  opts: { phone: string; name: string | null; amount: number; type: string; description: string; ref: string | null }
) {
  try {
    const label = opts.type === "meal" ? "Meal allowance" : "Service payment";
    const formattedAmount = `UGX ${Number(opts.amount).toLocaleString()}`;
    const greeting = opts.name ? `Dear ${opts.name}, ` : "";
    const refText = opts.ref ? ` Ref: ${opts.ref}` : "";

    const message = `${greeting}You have received ${formattedAmount} for ${opts.description}. ${label} from Great Agro Coffee.${refText}`;

    // Format phone for SMS
    let smsPhone = opts.phone.replace(/\D/g, "");
    if (smsPhone.startsWith("0")) smsPhone = "256" + smsPhone.slice(1);
    if (!smsPhone.startsWith("256")) smsPhone = "256" + smsPhone;

    await supabase.functions.invoke("send-sms", {
      body: {
        phone: smsPhone,
        message,
        userName: opts.name || "Receiver",
        messageType: "payout_confirmation",
        triggeredBy: "system",
        department: "admin",
      },
    });

    console.log('Operation recorded; private details omitted');
  } catch (err) {
    console.error('[Payout Poller] Failed to send SMS:', (err as Error)?.message ?? 'unknown');
  }
}
