import { withIpnSecret } from "../_shared/ipn-auth.ts";
import { requireMilling } from "../_shared/milling-access.ts";
import { validateCollection } from './collection-rules.ts';
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { normalizePhone, yoCollect } from "../_shared/yo-payments.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const YO_API_URL = "https://paymentsapi1.yo.co.ug/ybs/task.php";

function escapeXml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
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
  const __caller = await requireMilling(req, corsHeaders);
  if (__caller instanceof Response) return __caller;

  try {
    const body = await req.json();
    const { phone, amount, customer_id } = body;
    const db = createClient(Deno.env.get('SUPABASE_URL') || '',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '');
    const proposed = Array.isArray(body.allocations) && body.allocations.length ? body.allocations : [{ customer_id, amount }];
    const { data: customers, error: customerError } = await db.from('milling_customers').select('id,full_name,phone,current_balance').in('id', proposed.map((row: any) => row.customer_id));
    if (customerError) throw new Error('Saved customer balances could not be verified');
    const verified = validateCollection(phone,amount,proposed,customers || []);
    const allocations = Array.isArray(body.allocations) && body.allocations.length ? verified : [];
    const customer_name = verified[0]?.customer_name;
    const initiated_by = __caller.email || 'internal';

    // Two modes:
    // 1) Single: requires customer_id + customer_name
    // 2) Bulk: requires `allocations` = [{ customer_id, customer_name, amount }, ...]
    const isBulk = Array.isArray(allocations) && allocations.length > 0;

    if (!phone || !amount) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: phone, amount" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!isBulk && (!customer_id || !customer_name)) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: customer_id, customer_name" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (isBulk) {
      const allocSum = allocations.reduce((s: number, a: any) => s + Number(a.amount || 0), 0);
      if (Math.round(allocSum) !== Math.round(Number(amount))) {
        return new Response(
          JSON.stringify({ error: `Allocations sum (${allocSum}) must equal amount (${amount})` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      for (const a of allocations) {
        if (!a.customer_id || !a.customer_name || !a.amount) {
          return new Response(
            JSON.stringify({ error: "Each allocation needs customer_id, customer_name, amount" }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }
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

    // Generate a unique reference
    const refPrefix = isBulk ? "MILLBULK" : "MILL";
    const ref = `${refPrefix}-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    // Build callback URL
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const callbackUrl = await withIpnSecret(`${supabaseUrl}/functions/v1/milling-momo-callback`);

    const narrative = isBulk
      ? `Bulk milling collection (${allocations.length} customers)`
      : `Milling payment from ${customer_name}`;
    const providerRefText = isBulk
      ? `Bulk Milling UGX ${numAmount.toLocaleString()}`
      : `Milling UGX ${numAmount.toLocaleString()}`;

    // Ask the customer to approve the payment (through the payment server when it is switched on)
    const collected = await yoCollect({ reference: ref, phone: cleanPhone, amount: numAmount, narrative, providerReferenceText: providerRefText, notifyUrl: callbackUrl, failureUrl: callbackUrl });
    console.log(`[Milling MoMo] Collection ${ref}: started=${collected.started}${collected.uncertain ? " (answer not confirmed)" : ""}`);
    const txRefMatch = collected.transactionRef ? [collected.transactionRef, collected.transactionRef] : null;

    if (collected.started) {
      // Store pending transaction in milling_momo_transactions
      const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
      const supabaseClient = createClient(supabaseUrl, supabaseServiceKey);

      const insertRow: any = {
        reference: ref,
        yo_reference: txRefMatch?.[1]?.trim() || null,
        customer_id: isBulk ? allocations[0].customer_id : customer_id,
        customer_name: isBulk
          ? `Bulk (${allocations.length} customers)`
          : customer_name,
        phone: cleanPhone,
        amount: numAmount,
        status: "pending",
        initiated_by: initiated_by || "unknown",
        metadata: isBulk
          ? { type: "bulk", allocations: allocations.map((a: any) => ({
              customer_id: a.customer_id,
              customer_name: a.customer_name,
              amount: Number(a.amount),
            })) }
          : {},
      };
      await supabaseClient.from("milling_momo_transactions").insert(insertRow);

      return new Response(
        JSON.stringify({
          status: "success",
          message: "A payment prompt has been sent to the customer's phone. They need to enter their PIN to confirm.",
          ref,
          transactionRef: txRefMatch?.[1]?.trim(),
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else {
      const errorMsg = collected.errorMessage || "Yo Payments rejected the request";
      console.error(`[Milling MoMo] Failed: ${errorMsg}`);
      return new Response(
        JSON.stringify({ status: "error", message: errorMsg }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  } catch (error) {
    console.error("Milling MoMo collection error:", error);
    const errorMsg = error instanceof Error ? (error as Error).message : "Unknown error";
    return new Response(
      JSON.stringify({ error: errorMsg }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
