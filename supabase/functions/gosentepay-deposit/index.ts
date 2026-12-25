import { withIpnSecret } from "../_shared/ipn-auth.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { normalizePhone } from "../_shared/yo-payments.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { gosenteDeposit, isGosenteSuccess } from "../_shared/gosentepay.ts";
import { ownedDepositMatches } from '../_shared/deposit-authorization.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-supabase-authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const YO_API_URL = "https://paymentsapi1.yo.co.ug/ybs/task.php";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function getProviderCode(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const local = digits.startsWith("256") ? "0" + digits.slice(3) : digits;
  if (local.startsWith("077") || local.startsWith("078") || local.startsWith("076") || local.startsWith("079")) return "MTN";
  if (local.startsWith("070") || local.startsWith("075") || local.startsWith("074")) return "AIRTEL";
  return "MTN";
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") || req.headers.get("authorization") || req.headers.get("x-supabase-authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const token = authHeader.replace("Bearer ", "").trim();

    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error("Supabase auth environment is not configured");
    }

    const authClient = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? supabaseAnonKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
        global: { headers: { Authorization: authHeader } },
      }
    );

    const { data: userData, error: userErr } = await authClient.auth.getUser(token);
    if (userErr || !userData?.user) {
      console.error("[Yo Payments Deposit] Auth failed:", userErr?.message ?? "No user returned");
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { phone, amount, email, ref } = await req.json();

    if (!phone || !amount || !ref) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: phone, amount, ref" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const cleanPhone = normalizePhone(phone);
    if (cleanPhone.length < 12) {
      return new Response(
        JSON.stringify({ error: "Phone number must start with 256 and be at least 12 digits" }),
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

    // Authorize the saved transaction before contacting either provider.
    const svcUpdate = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
    const { data: own, error: savedError } = await svcUpdate
      .from('mobile_money_transactions')
      .select('user_id, amount, phone, status, transaction_type')
      .eq('transaction_ref', ref)
      .eq('user_id', userData.user.id)
      .maybeSingle();
    let saved = own;
    // The person whose saved request this is: the caller, or the borrower an administrator is collecting from.
    let owner = userData.user.id;
    // An administrator may start a loan repayment collection for a borrower, and only one they saved
    // themselves (the loan tracker writes who started it). Everything else stays the caller's own request.
    if (!saved && !savedError) {
      const { data: other } = await svcUpdate
        .from('mobile_money_transactions')
        .select('user_id, amount, phone, status, transaction_type, provider_response')
        .eq('transaction_ref', ref)
        .maybeSingle();
      const startedBy = (other?.provider_response as { initiated_by?: string } | null)?.initiated_by;
      if (other && other.transaction_type === 'loan_repayment' && startedBy === userData.user.id) {
        const asCaller = createClient(supabaseUrl, supabaseAnonKey, {
          auth: { autoRefreshToken: false, persistSession: false },
          global: { headers: { Authorization: `Bearer ${token}` } },
        });
        const { data: isAdmin } = await asCaller.rpc('is_current_user_admin');
        if (isAdmin === true) {
          saved = other;
          owner = other.user_id;
        }
      }
    }
    const savedRequest = saved ? { ...saved, phone: normalizePhone(saved.phone) } : null;
    if (savedError || !ownedDepositMatches(savedRequest, owner, numAmount, cleanPhone)) {
      return new Response(JSON.stringify({ ok: false, error: 'Deposit request not authorized' }), {
        status: savedError ? 503 : 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Where the payment service reports the outcome
    const callbackUrl = await withIpnSecret(`${supabaseUrl}/functions/v1/gosentepay-callback`);

    // ==============================================================
    // Every deposit goes through GosentePay, whatever the amount (owner's
    // instruction, 24 Dec 2026). No other service is asked afterwards: a
    // second request could prompt the person to pay twice.
    // ==============================================================
    {
      try {
        console.log(`[Deposit Router] Routing UGX ${numAmount} deposit via GosentePay for ${cleanPhone}, ref: ${ref}`);

        // Flag the transaction as gosentepay so status-check + callback know how to handle it.
        await svcUpdate
          .from("mobile_money_transactions")
          .update({ provider: "gosentepay" })
          .eq("transaction_ref", ref)
          .eq("user_id", owner);

        const { status, body: gpBody } = await gosenteDeposit({
          phone: cleanPhone,
          amount: numAmount,
          email: (email && String(email).trim()) || "system@greatagrocoffee.com",
          ref,
          callback: callbackUrl,
        });

        const inner = gpBody?.data ?? gpBody;
        if (isGosenteSuccess(status, gpBody)) {
          return new Response(
            JSON.stringify({
              status: "success",
              code: 200,
              message: inner?.message || "A payment prompt has been sent to your phone. Enter your PIN to confirm.",
              ref,
              provider: "gosentepay",
            }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const errMsg = inner?.message || gpBody?.message || "The deposit could not be started. Please try again shortly.";
        console.error(`[GosentePay Deposit] Failed: ${errMsg}`, gpBody);
        return new Response(
          JSON.stringify({ status: "error", code: 400, message: errMsg }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      } catch (gpErr) {
        // The request may or may not have reached the person's phone: asking another service now could
        // prompt them to pay twice, so the outcome is reported as unknown and the saved request stays pending.
        console.error("[GosentePay Deposit] Outcome unknown:", gpErr);
        return new Response(
          JSON.stringify({ status: "unknown", ref, provider: "gosentepay" }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }
  } catch (error) {
    console.error("Yo Payments deposit error:", error);

    const errorMsg = error instanceof Error ? (error as Error).message : "Unknown error";
    const isConnectionError = errorMsg.includes("Connection refused") || errorMsg.includes("ECONNREFUSED") || errorMsg.includes("tcp connect error");

    const userMessage = isConnectionError
      ? "Mobile money service is temporarily unavailable. Please try again later."
      : "Unable to process deposit at this time.";

    return new Response(
      JSON.stringify({ error: userMessage }),
      { status: isConnectionError ? 503 : 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
