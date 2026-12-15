import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireInternalOrAdmin } from "../_shared/internal-auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const deny = await requireInternalOrAdmin(req, corsHeaders);
  if (deny) return deny;

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(url, serviceKey);

  try {
    // This legacy Yo job retains its queue selection, but every payout now goes
    // through the same secured wallet boundary as a manual Finance release.
    const { data: pendingPayouts, error: fetchError } = await supabase
      .from("withdrawal_requests")
      .select("id,amount,disbursement_phone,phone_number,request_ref")
      .eq("status", "approved")
      .eq("payment_channel", "MOBILE_MONEY")
      .eq("payout_status", "pending")
      .is("payout_attempted_at", null)
      .not("finance_approved_at", "is", null)
      .not("admin_approved_1_at", "is", null)
      .not("approved_at", "is", null)
      .order("approved_at", { ascending: true })
      .limit(5);
    if (fetchError) throw fetchError;

    let processed = 0;
    let failed = 0;
    let uncertain = 0;
    for (const withdrawal of pendingPayouts ?? []) {
      const response = await fetch(`${url}/functions/v1/disburse-approval-request`, {
        method: "POST",
        headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: withdrawal.id,
          provider: "yo",
          phone: withdrawal.disbursement_phone || withdrawal.phone_number,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (result?.ok) processed++;
      else {
        failed++;
        if (result?.payout_status === "uncertain") uncertain++;
      }
    }

    return new Response(JSON.stringify({
      status: "ok",
      processed,
      failed,
      uncertain,
      total: pendingPayouts?.length ?? 0,
      message: "Legacy queue completed through secured wallet releases",
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Auto-disburse error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
