import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { yoPayout, normalizePhone } from "../_shared/yo-payments.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/**
 * Send SMS directly via YoolaSMS after successful payout
 */
async function sendPayoutSMS(phone: string, employeeName: string, amount: number, ref: string) {
  try {
    const apiKey = Deno.env.get("YOOLA_SMS_API_KEY");
    if (!apiKey) {
      console.error("YOOLA_SMS_API_KEY not configured, skipping SMS");
      return;
    }

    let smsPhone = phone.replace(/\D/g, "");
    if (smsPhone.startsWith("256")) smsPhone = "+" + smsPhone;
    else if (smsPhone.startsWith("0")) smsPhone = "+256" + smsPhone.slice(1);
    else smsPhone = "+256" + smsPhone;

    const message = `Dear ${employeeName}, your withdrawal of UGX ${amount.toLocaleString()} has been APPROVED and sent to your Mobile Money number ${phone}. Ref: ${ref}. Great Agro Coffee.`;

    console.log("Sending payout SMS to:", smsPhone);

    const smsResponse = await fetch("https://yoolasms.com/api/v1/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: smsPhone, message, api_key: apiKey }),
    });

    const smsResult = await smsResponse.text();
    console.log("Payout SMS response:", smsResponse.status, smsResult);
  } catch (smsErr) {
    console.error("Payout SMS error (non-blocking):", smsErr);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Require an authenticated caller — these endpoints move real money.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const authClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: userData, error: userErr } = await authClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Authorize: caller must be Admin OR have Finance permission
    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );
    const { data: callerEmp } = await adminClient
      .from("employees")
      .select("role, permissions, status")
      .eq("auth_user_id", userData.user.id)
      .maybeSingle();
    const isAdmin = callerEmp?.role === "Super Admin" || callerEmp?.role === "Administrator";
    const isFinance = Array.isArray(callerEmp?.permissions) && callerEmp.permissions.includes("Finance");
    if (!callerEmp || callerEmp.status !== "Active" || (!isAdmin && !isFinance)) {
      return new Response(
        JSON.stringify({ error: "Forbidden — Finance or Admin role required" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!Deno.env.get("YO_API_USERNAME") || !Deno.env.get("YO_API_PASSWORD")) {
      throw new Error("Yo Payments API credentials not configured");
    }

    const body = await req.json().catch(() => ({}));
    const ref = typeof body.ref === 'string' ? body.ref.trim() : '';
    const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
    if (!ref && !requestId) throw new Error('Saved approved withdrawal reference required');
    const approvedStatuses = ['approved', 'Approved'];
    let matches: any[] = [];
    if (requestId) {
      const r = await adminClient.from('approval_requests').select('*').eq('id', requestId).in('status', approvedStatuses).limit(2);
      if (r.error) throw new Error('Saved withdrawal could not be verified');
      matches = r.data || [];
    } else {
      const [w, a] = await Promise.all([
        adminClient.from('withdrawal_requests').select('*').eq('request_ref', ref).eq('status', 'approved').limit(2),
        adminClient.from('approval_requests').select('*').eq('details->>ref', ref).in('status', approvedStatuses).limit(2),
      ]);
      if (w.error || a.error) throw new Error('Saved withdrawal could not be verified');
      matches = [...(w.data || []), ...(a.data || [])];
    }
    if (matches.length !== 1) throw new Error('A unique approved withdrawal is required');
    const saved = matches[0];
    const phone = saved.payout_phone || saved.disbursement_phone || saved.phone_number || saved.details?.phoneNumber || saved.details?.phone;
    const amount = saved.amount;
    const employeeName = saved.employee_name || saved.requester_name || saved.requestedby_name || 'Employee';

    if (!phone || !amount) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: phone, amount" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const cleanPhone = normalizePhone(phone);
    
    if (cleanPhone.length < 12) {
      return new Response(
        JSON.stringify({ error: "Phone number must be at least 12 digits with country code 256" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount < 500) {
      return new Response(
        JSON.stringify({ error: "Amount must be at least 500 UGX" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`Initiating Yo Payments payout: ${cleanPhone}, UGX ${numAmount}, ref: ${ref}`);

    const result = await yoPayout({
      phone: cleanPhone,
      amount: numAmount,
      narrative: ref ? `Wallet withdrawal - ${ref}` : "Wallet withdrawal",
      privateRef: `WD-${String(saved.id).slice(0, 8)}-${Date.now()}`,
    });
    // -22 = Yo holds the request (awaiting authorisation or confirmation). It is reported as sent with
    // our reference so the status checker settles it; it must not be treated as failed or sent again.
    if (!result.success && /StatusCode:\s*-22/.test(String(result.statusMessage || ""))) {
      return new Response(
        JSON.stringify({ status: "success", code: 200, message: "Payout sent; awaiting confirmation", ref: result.transactionRef || ref }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (result.success) {
      const txRef = result.transactionRef || ref || `YO-${Date.now()}`;

      // Send SMS notification
      if (employeeName) {
        await sendPayoutSMS(cleanPhone, employeeName, numAmount, txRef);
      }

      return new Response(
        JSON.stringify({
          status: "success",
          code: 200,
          message: result.statusMessage || "Payout initiated successfully via Yo Payments",
          ref: txRef,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else {
      return new Response(
        JSON.stringify({
          status: "error",
          code: 400,
          message: result.errorMessage || "Payout failed via Yo Payments",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  } catch (error) {
    console.error("Yo Payments payout error:", error);

    const errorMsg = error instanceof Error ? (error as Error).message : "Unknown error";
    const isConnectionError = errorMsg.includes("Connection refused") || errorMsg.includes("ECONNREFUSED") || errorMsg.includes("tcp connect error");

    return new Response(
      JSON.stringify({
        error: isConnectionError
          ? "Mobile money payout service is temporarily unavailable. Please try again later."
          : "Unable to process payout at this time.",
      }),
      { status: isConnectionError ? 503 : 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
