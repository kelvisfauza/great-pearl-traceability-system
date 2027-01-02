import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireInternalOrAdmin } from "../_shared/internal-auth.ts";
import { gosenteStatus, interpretGosenteTxStatus, payoutAccountingRpc } from "../_shared/gosentepay.ts";
import { dispatchTreasuryAlertNotifications } from "../_shared/treasury-alert-notifications.ts";
import { nightlyDue } from "./nightly-rules.ts";
import { runNightlyReconciliation } from "./nightly.ts";
import { administratorCaller, listFailedWithdrawals, returnFailedWithdrawal } from "./failed-withdrawals.ts";

/** After midnight Uganda time, run the once-a-night reconciliation (it refuses a second run). */
async function wakeNightly(supabase: any, yoFresh: boolean) {
  if (!nightlyDue(new Date()).due) return null;
  try { return await runNightlyReconciliation(supabase, { yo_fresh: yoFresh }); }
  catch (e) { console.error("nightly reconciliation", e); return { ok: false }; }
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const fmt = (n: number) => `UGX ${Math.round(Number(n || 0)).toLocaleString()}`;

/**
 * Hourly treasury watchdog:
 *  1. Syncs the Yo Payments float.
 *  2. Flags fund accounts that are empty or below their alert level.
 *  3. Compares Yo + GosentePay against the sum of all treasury accounts (drift).
 *  4. Emails + texts active administrators about any new/unnotified alert.
 */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  { const __deny = await requireInternalOrAdmin(req, corsHeaders); if (__deny) return __deny; }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const results: Record<string, unknown> = {};
  const requestBody = await req.json().catch(() => ({}));

  // Treasury's "Failed withdrawals" list and an administrator's return of one. No payout is ever sent here.
  if (requestBody?.failed_withdrawals === "list" || requestBody?.failed_withdrawals === "return") {
    const reply = (value: unknown) => new Response(JSON.stringify(value), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    try {
      if (requestBody.failed_withdrawals === "list") return reply(await listFailedWithdrawals(supabase));
      const caller = await administratorCaller(req);
      if (!caller) return reply({ ok: false, error: "Only an administrator can return a failed withdrawal" });
      return reply(await returnFailedWithdrawal(supabase, caller, String(requestBody.request_id || "")));
    } catch (error) {
      console.error("failed withdrawals", error);
      return reply({ ok: false, error: (error as Error)?.message || "Failed withdrawals could not be checked" });
    }
  }

  try {
    // Failure triggers wake a notification-only pass, before any provider or accounting work.
    try {
      results.notifications = await dispatchTreasuryAlertNotifications(supabase);
    } catch (error) {
      results.notification_error = (error as Error)?.message || String(error);
      console.error("treasury alert notification", error);
    }
    // Read-only preview of tonight's reconciliation: no wallet change, no email, no run record.
    if (requestBody?.nightly_dry_run === true) {
      return new Response(JSON.stringify(await runNightlyReconciliation(supabase, { dry_run: true })), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (requestBody?.notifications_only === true) {
      return new Response(JSON.stringify({ ok: !results.notification_error, ...results }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Accounting-only recovery: never call a payout endpoint from this watchdog.
    const { data: recovery, error: recoveryError } = await supabase.rpc("recover_gosentepay_payout_accounting");
    if (recoveryError) throw recoveryError;
    results.accounting_recovery = recovery;

    const { data: uncertain, error: uncertainError } = await supabase.from("gosentepay_payout_receipts")
      .select("reference").eq("status", "prepared").lt("created_at", new Date(Date.now() - 600000).toISOString()).limit(50);
    if (uncertainError) throw uncertainError;
    for (const receipt of uncertain || []) {
      try {
        const lookup = await gosenteStatus(receipt.reference);
        if (lookup.status < 200 || lookup.status >= 300) continue;
        const outcome = interpretGosenteTxStatus(lookup.body);
        if (outcome === "pending") continue;
        await payoutAccountingRpc("mark_gosentepay_payout_outcome", { p_reference: receipt.reference, p_accepted: outcome === "successful" });
        if (outcome === "successful") await payoutAccountingRpc("settle_gosentepay_payout", { p_reference: receipt.reference });
      } catch { console.error("Payout status/accounting requires review", receipt.reference); }
    }

    // Legacy Finance payouts need real provider confirmation, not a saved "sent" label.
    const { data: baseline, error: baselineError } = await supabase.from("gosentepay_balance_log")
      .select("created_at").in("change_type", ["manual_reconcile", "reconciliation"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (baselineError) throw baselineError;
    // Never deduct old payouts already included in a later provider balance reset.
    const legacySince = new Date(Math.max(Date.now() - 30 * 86400000, baseline ? Date.parse(baseline.created_at) : 0)).toISOString();
    const { data: legacy, error: legacyError } = await supabase.from("approval_requests")
      .select("id, amount, payout_ref").eq("payout_provider", "gosente").eq("payout_status", "sent")
      .gte("payout_completed_at", legacySince).order("payout_completed_at", { ascending: false }).limit(100);
    if (legacyError) throw legacyError;
    results.legacy_recovered = [];
    for (const payment of legacy || []) {
      const reference = String(payment.payout_ref || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 30);
      if (!reference) continue;
      const { data: log, error: logError } = await supabase.from("gosentepay_balance_log").select("id")
        .eq("reference", reference).eq("change_type", "payout_deduction").maybeSingle();
      if (logError) throw logError;
      if (log) continue;
      try {
        const lookup = await gosenteStatus(reference);
        if (lookup.status < 200 || lookup.status >= 300 || interpretGosenteTxStatus(lookup.body) !== "successful") continue;
        await payoutAccountingRpc("prepare_gosentepay_payout", { p_reference: reference, p_amount: Number(payment.amount) });
        await payoutAccountingRpc("mark_gosentepay_payout_outcome", { p_reference: reference, p_accepted: true });
        await payoutAccountingRpc("settle_gosentepay_payout", { p_reference: reference });
        (results.legacy_recovered as string[]).push(payment.id);
      } catch { console.error("Legacy payout needs provider/accounting review", payment.id); }
    }

    // Waiting GosentePay withdrawals: pay if funded, cancel after 12h; low-balance alert.
    try {
      const q = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/gosente-funding-queue`, { method: "POST",
        headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": "application/json" }, body: "{}" });
      results.funding_queue = await q.json().catch(() => null);
    } catch (e) { console.error("funding queue", e); }

    // A failed sync must not manufacture a new real-money mismatch from stale data.
    const { data: sync, error: syncError } = await supabase.functions.invoke("sync-yo-balance", { body: {} });
    if (syncError || sync?.ok !== true) throw new Error("Yo balance refresh failed; reconciliation was not updated");
    results.yo_sync = { ok: true };

    const { data: accounts, error: accErr } = await supabase.from("treasury_accounts").select("*").eq("is_active", true);
    if (accErr) throw accErr;

    const newAlerts: Array<{ account_code: string | null; alert_type: string; amount_required: number | null; balance_at_alert: number | null; message: string; metadata: Record<string, unknown> }> = [];

    // 2. Empty / low fund accounts (dedupe: one open alert per account+type)
    const { data: openAlerts, error: alertReadError } = await supabase.from("treasury_alerts").select("account_code, alert_type").is("resolved_at", null);
    if (alertReadError) throw alertReadError;
    const openKeys = new Set((openAlerts || []).map((a: any) => `${a.account_code}:${a.alert_type}`));

    for (const a of accounts || []) {
      if (!["fund", "income"].includes(a.kind)) continue;
      const bal = Number(a.balance);
      const thr = Number(a.low_balance_threshold);
      if (bal <= 0 && !openKeys.has(`${a.code}:insufficient`)) {
        newAlerts.push({ account_code: a.code, alert_type: "insufficient", amount_required: null, balance_at_alert: bal,
          message: `${a.name} is EMPTY (${fmt(bal)}). All payments drawn from it are blocked until it is funded.`, metadata: { auto: true } });
      } else if (bal > 0 && thr > 0 && bal < thr && !openKeys.has(`${a.code}:low_balance`)) {
        newAlerts.push({ account_code: a.code, alert_type: "low_balance", amount_required: thr, balance_at_alert: bal,
          message: `${a.name} is running low: ${fmt(bal)} (alert level ${fmt(thr)}).`, metadata: { auto: true } });
      }
    }
    // Auto-resolve alerts for accounts that are healthy again
    for (const a of accounts || []) {
      const bal = Number(a.balance);
      const thr = Number(a.low_balance_threshold);
      if (bal > 0 && openKeys.has(`${a.code}:insufficient`)) {
        await supabase.from("treasury_alerts").update({ resolved_at: new Date().toISOString() }).eq("account_code", a.code).eq("alert_type", "insufficient").is("resolved_at", null);
      }
      if (bal >= thr && openKeys.has(`${a.code}:low_balance`)) {
        await supabase.from("treasury_alerts").update({ resolved_at: new Date().toISOString() }).eq("account_code", a.code).eq("alert_type", "low_balance").is("resolved_at", null);
      }
    }

    // 3. Drift check
    const { data: snapshot, error: snapshotError } = await supabase.rpc("treasury_reconciliation_snapshot");
    if (snapshotError || !snapshot || [snapshot.expected, snapshot.bank, snapshot.yo, snapshot.gosente].some(value => value === null || !Number.isFinite(Number(value)))) {
      throw new Error("Treasury balances could not be read; no reconciliation figure was produced");
    }
    const expected = Number(snapshot.expected);
    const bank = Number(snapshot.bank);
    const { data: thrRow, error: thresholdError } = await supabase.from("system_settings").select("setting_value").eq("setting_key", "treasury_drift_threshold").maybeSingle();
    if (thresholdError) throw thresholdError;
    const driftThreshold = Number((thrRow?.setting_value as any)?.amount ?? 50000);
    const actual = Number(snapshot.yo) + Number(snapshot.gosente) + bank;
    const drift = actual - expected;
    results.drift = { expected, actual, drift, threshold: driftThreshold };

    if (Math.abs(drift) >= driftThreshold) {
      const message = `Recorded provider balances (Yo ${fmt(Number(snapshot.yo))} + GosentePay ${fmt(Number(snapshot.gosente))}) plus saved Cash at Bank ${fmt(bank)} total ${fmt(actual)}; system accounts total ${fmt(expected)}; difference ${drift >= 0 ? "+" : "−"}${fmt(Math.abs(drift))}. Review payout records and cash paid out of money still counted at the bank. Funding is not automatically required.`;
      const metadata = { expected, actual, drift, checked_at: new Date().toISOString(), pending_accounting: snapshot.pending_accounting, uncertain_payouts: snapshot.uncertain_payouts };
      if (!openKeys.has("null:drift") && !openKeys.has(":drift")) {
        newAlerts.push({ account_code: null, alert_type: "drift", amount_required: expected, balance_at_alert: actual,
          message, metadata });
      } else {
        const { error } = await supabase.from("treasury_alerts").update({ message, metadata, amount_required: expected, balance_at_alert: actual })
          .eq("alert_type", "drift").is("resolved_at", null);
        if (error) throw error;
      }
    } else {
      await supabase.from("treasury_alerts").update({ resolved_at: new Date().toISOString() }).eq("alert_type", "drift").is("resolved_at", null);
    }

    if (newAlerts.length) {
      await supabase.from("treasury_alerts").insert(newAlerts);
    }

    // Notify active admins about alerts created by this reconciliation pass too.
    try {
      const notifications = await dispatchTreasuryAlertNotifications(supabase);
      results.notifications_after_checks = notifications;
      results.pending_notifications = notifications.claimed;
      results.notified = notifications.recipients;
    } catch (error) {
      results.notification_after_checks_error = (error as Error)?.message || String(error);
      console.error("treasury alert notification after checks", error);
    }

    results.nightly = await wakeNightly(supabase, true);
    return new Response(JSON.stringify({ ok: true, ...results }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    console.error("treasury-monitor error:", err);
    // The night's report still goes out when a check above failed; it labels the balance as not refreshed.
    results.nightly = await wakeNightly(supabase, false);
    return new Response(JSON.stringify({ ok: false, error: err?.message || String(err), ...results }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
