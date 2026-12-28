import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { treasuryReserve, treasuryRelease } from "../_shared/treasury.ts";
import { yoPayout, normalizePhone } from "../_shared/yo-payments.ts";
import { gosenteWithdraw, isGosenteSuccess } from "../_shared/gosentepay.ts";
import { requireInternalOrAdmin } from "../_shared/internal-auth.ts";
import { prepareExternalPayout, completeExternalPayout } from "../_shared/external-payout.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  { const __deny = await requireInternalOrAdmin(req, corsHeaders); if (__deny) return __deny; }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const proposal = await prepareExternalPayout(req, supabase, "meal", await req.json(), corsHeaders);
    if (!proposal.ready) return proposal.response;
    const { phone, amount, withdrawCharge, description, receiverName, initiatedBy, initiatedByName, gateway, paymentMethod } = proposal.body;
    const chosenGateway = gateway === "gosente" ? "gosente" : "yo";

    if (paymentMethod !== "cash" && chosenGateway === "yo" && (!Deno.env.get("YO_API_USERNAME") || !Deno.env.get("YO_API_PASSWORD"))) {
      throw new Error("Yo Payments API credentials not configured");
    }

    if ((paymentMethod !== "cash" && !phone) || !amount || !description) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: phone, amount, description" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const cleanPhone = phone ? normalizePhone(phone) : "N/A";
    if (paymentMethod !== "cash" && cleanPhone.length < 12) {
      return new Response(
        JSON.stringify({ error: "Invalid phone number format" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const numAmount = Number(amount);
    const numCharge = Number(withdrawCharge || 0);
    const totalAmount = numAmount + numCharge;

    if (isNaN(numAmount) || numAmount < 500) {
      return new Response(
        JSON.stringify({ error: "Amount must be at least 500 UGX" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create record first
    const { data: record, error: insertError } = await supabase
      .from("meal_disbursements")
      .insert({
        external_request_id: proposal.sourceId,
        receiver_phone: cleanPhone,
        receiver_name: receiverName || null,
        description,
        amount: numAmount,
        withdraw_charge: numCharge,
        total_amount: totalAmount,
        yo_status: "pending",
        initiated_by: initiatedBy,
        initiated_by_name: initiatedByName,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Insert error:", insertError);
      throw new Error("Failed to create disbursement record");
    }

    if (paymentMethod === "cash") {
      const { error } = await supabase.from("meal_disbursements").update({ yo_status: "cash" }).eq("id", record.id);
      if (error) throw error;
      await completeExternalPayout(supabase, proposal.sourceId, record.id, "cash");
      return new Response(JSON.stringify({ success: true, status: "cash", message: "Cash payment independently approved and recorded", recordId: record.id }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Initiate Yo Payment
    const narrative = `Meal allowance - ${description} - ${receiverName || cleanPhone}`;
    console.log(`[Meal Disbursement] Sending UGX ${totalAmount} to ${cleanPhone} via ${chosenGateway}: ${narrative}`);

    // Treasury pool: the money must come out of Operations before it is sent
    const treasuryRef = `MEAL-${record.id}`;
    let reserved: { ok: boolean; error?: string };
    try {
      reserved = await treasuryReserve({
        account: "operations",
        amount: totalAmount,
        reference: treasuryRef,
        description: narrative,
        name: receiverName || cleanPhone,
        performedBy: initiatedBy || "system",
        metadata: { meal_disbursement_id: record.id },
      });
    } catch (reserveErr) {
      // Never leave the record stuck on "pending" — mark it failed so it can be retried
      reserved = { ok: false, error: reserveErr instanceof Error ? reserveErr.message : "Treasury check failed" };
    }
    if (!reserved.ok) {
      await supabase.from("meal_disbursements")
        .update({ yo_status: "failed", yo_raw_response: reserved.error ?? "Treasury blocked", updated_at: new Date().toISOString() })
        .eq("id", record.id);
      return new Response(
        JSON.stringify({
          success: false,
          status: "failed",
          message: reserved.error || "Operations / Procurement account cannot cover this payment",
          error: reserved.error || "Operations / Procurement account cannot cover this payment",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    let result: { success: boolean; transactionRef?: string | null; rawResponse?: string | null; statusMessage?: string; errorMessage?: string };

    if (chosenGateway === "gosente") {
      const ref = `MEAL-${record.id}-${Date.now()}`;
      try {
        const gs = await gosenteWithdraw({
          phone: cleanPhone,
          amount: totalAmount,
          email: initiatedBy || "operations@greatpearlcoffee.com",
          // Gosente rejects otherwise valid withdrawals when meal details make
          // the payment narration too long. The full description remains on
          // the meal_disbursements record for audit and display purposes.
          reason: `Meal allowance - ${receiverName || cleanPhone}`,
          ref,
        });
        const ok = isGosenteSuccess(gs.status, gs.body);
        result = {
          success: ok,
          transactionRef: gs.body?.data?.ref ?? gs.body?.ref ?? ref,
          rawResponse: JSON.stringify(gs.body ?? {}),
          errorMessage: ok ? undefined : (gs.body?.message || `GosentePay error ${gs.status}`),
        };
      } catch (gsErr) {
        result = {
          success: false,
          transactionRef: ref,
          rawResponse: String(gsErr),
          errorMessage: gsErr instanceof Error ? gsErr.message : "GosentePay request failed",
        };
      }
    } else {
      result = await yoPayout({
        phone: cleanPhone,
        amount: totalAmount,
        narrative,
        privateRef: `MEAL-${String(record.id).slice(0, 8)}-${Date.now()}`,
      });
    }

    // Update record with Yo result
    // Check for -22 (pending authorization) in statusMessage or raw response
    const rawResp = result.rawResponse || '';
    const isPending22 = result.statusMessage?.includes("-22") || rawResp.includes("<StatusCode>-22</StatusCode>");
    
    let yoStatus = "failed";
    if (result.success) {
      yoStatus = "success";
    } else if (isPending22) {
      yoStatus = "pending_approval";
    }

    if (yoStatus === "failed") {
      await treasuryRelease({
        account: "operations",
        amount: totalAmount,
        reference: treasuryRef,
        description: `Meal payment failed — funds returned (${receiverName || cleanPhone})`,
        performedBy: initiatedBy || "system",
      });
    }

    await supabase
      .from("meal_disbursements")
      .update({
        yo_reference: result.transactionRef || null,
        yo_status: yoStatus,
        yo_raw_response: result.rawResponse || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", record.id);

    // Send email notification to all admins
    const { data: admins } = await supabase
      .from("employees")
      .select("email, name")
      .eq("role", "admin")
      .eq("status", "Active");

    if (admins && admins.length > 0) {
      for (const admin of admins) {
        try {
          await supabase.functions.invoke("send-transactional-email", {
            body: {
              templateName: "meal-disbursement-notification",
              recipientEmail: admin.email,
              idempotencyKey: `meal-disbursement-${record.id}-${admin.email}`,
              templateData: {
                adminName: admin.name,
                receiverName: receiverName || "Unknown",
                receiverPhone: cleanPhone,
                amount: numAmount.toLocaleString(),
                withdrawCharge: numCharge.toLocaleString(),
                totalAmount: totalAmount.toLocaleString(),
                description,
                initiatedByName,
                yoStatus,
                yoReference: result.transactionRef || "N/A",
                date: new Date().toLocaleDateString("en-UG", { dateStyle: "full" }),
              },
            },
          });
        } catch (emailErr) {
          console.error('Admin email failed:', (emailErr as Error)?.message ?? 'unknown');
        }
      }
    }

    await completeExternalPayout(supabase, proposal.sourceId, record.id, yoStatus);
    return new Response(
      JSON.stringify({
        success: result.success || yoStatus === "pending_approval",
        status: yoStatus,
        message: yoStatus === "success"
          ? "Meal money sent successfully"
          : yoStatus === "pending_approval"
          ? "Payment sent, pending authorization in Yo dashboard"
          : result.errorMessage || "Payment failed",
        ref: result.transactionRef,
        recordId: record.id,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Meal disbursement error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? (error as Error).message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
