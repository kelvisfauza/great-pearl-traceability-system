import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { resolveYoTransactionStatus } from "../_shared/yo-status.ts";
import { gosenteStatus, interpretGosenteTxStatus } from "../_shared/gosentepay.ts";
import { requireInternalOrAdmin } from "../_shared/internal-auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const deny = await requireInternalOrAdmin(req, corsHeaders);
  if (deny) return deny;

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );
    const username = Deno.env.get("YO_API_USERNAME") ?? "";
    const password = Deno.env.get("YO_API_PASSWORD") ?? "";

    const { data: withdrawals, error: fetchError } = await supabase
      .from("instant_withdrawals")
      .select("*")
      .in("payout_status", ["pending", "pending_approval", "sent", "uncertain"])
      .order("created_at", { ascending: true })
      .limit(100);
    if (fetchError) throw fetchError;

    let resolved = 0;
    let refunded = 0;
    let completed = 0;
    for (const wd of withdrawals ?? []) {
      const isGosente = String(wd.payment_provider || "").toLowerCase() === "gosente";
      let outcome: "successful" | "failed" | "pending" = "pending";
      let evidence: Record<string, unknown> = {};

      try {
        if (isGosente && wd.payout_status === "pending_approval") {
          // This record has not been sent: it is waiting for an Admin decision.
          // Preserve the existing 24-hour expiry only for that pre-send state.
          const hoursOld = (Date.now() - new Date(wd.created_at).getTime()) / 3_600_000;
          if (hoursOld <= 24) continue;
          outcome = "failed";
          evidence = { pre_send: true, reason: "Expired before Admin/Finance sent any provider payout" };
        } else if (isGosente) {
          const response = await gosenteStatus(wd.payout_ref);
          if (response.status < 200 || response.status >= 300) continue;
          outcome = interpretGosenteTxStatus(response.body);
          const transaction = response.body?.data ?? response.body;
          if (outcome !== "pending" && (transaction?.ref !== wd.payout_ref || Number(transaction?.amount) !== Number(wd.amount))) {
            throw new Error("Provider result does not match the saved instant withdrawal");
          }
          evidence = {
            ref: transaction?.ref,
            amount: Number(transaction?.amount),
            transaction_status: outcome,
            reason: transaction?.message || response.body?.message || null,
          };
        } else {
          if (!username || !password) throw new Error("Yo credentials are unavailable");
          const result = await resolveYoTransactionStatus(username, password, [wd.payout_ref, wd.ledger_reference]);
          if (result.resolvedStatus === "completed") outcome = "successful";
          else if (result.resolvedStatus === "failed") outcome = "failed";
          evidence = { checked_reference: result.checkedReference, statusMessage: result.statusMessage, reason: result.statusMessage };
        }

        // Pending, downtime and age alone never release a submitted payout.
        if (outcome === "pending") continue;
        const { data: reconciled, error } = await supabase.rpc("reconcile_instant_withdrawal", {
          p_instant_id: wd.id,
          p_reference: wd.payout_ref,
          p_outcome: outcome,
          p_evidence: evidence,
        });
        if (error || !(reconciled as any)?.ok) throw new Error(error?.message || (reconciled as any)?.error || "Reconciliation failed");
        if (!(reconciled as any).already_reconciled) {
          resolved++;
          if (outcome === "failed") refunded++;
          else completed++;
        }
      } catch (error) {
        console.error(`[WD Poller] ${wd.id} (${wd.payout_ref}) reconciliation failed`, error);
      }
    }

    const summary = { checked: withdrawals?.length ?? 0, resolved, completed, refunded };
    return new Response(JSON.stringify(summary), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[WD Poller] Error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Poller failed" }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
