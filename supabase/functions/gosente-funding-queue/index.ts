// Pays withdrawals waiting for GosentePay funding (oldest first), cancels them after 12h,
// and texts the owner once when the GosentePay balance falls below UGX 30,000.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { requireInternalOrAdmin } from "../_shared/internal-auth.ts";
import { gosenteWithdrawFee } from "../_shared/gosentepay-fees.ts";
import { loadProviderSettings } from "../_shared/provider-settings.ts";
import { pickPayoutProvider, readYoBalances, switchExpired, yoMoneyFor } from "../_shared/finance-switch.ts";

const LOW_LEVEL = 30000;
const OWNER_EMAIL = "fauzakusa@greatpearlcoffee.com";
const reply = (b: Record<string, unknown>) => new Response(JSON.stringify(b), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const deny = await requireInternalOrAdmin(req, corsHeaders); if (deny) return deny;
  const url = Deno.env.get("SUPABASE_URL")!, key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, key);
  const out: Record<string, unknown> = { paid: 0, cancelled: 0, retried: 0 };
  try {
    const { data: owner } = await db.from("employees").select("name, phone").ilike("email", OWNER_EMAIL).maybeSingle();
    const sms = async (phone: string | null | undefined, message: string, userName: string, messageType = "treasury_alert") => {
      if (!phone) return;
      try { await db.functions.invoke("send-sms", { body: { phone, message, userName, messageType, department: "Finance" } }); } catch (e) { console.error("sms", e); }
    };

    // 1. Low balance alert, once until the balance recovers.
    const { data: gp, error: gpErr } = await db.from("gosentepay_balance").select("balance").limit(1).maybeSingle();
    if (gpErr) throw gpErr;
    const bal = Number((gp as any)?.balance ?? 0);
    const { data: open } = await db.from("treasury_alerts").select("id").eq("alert_type", "gosente_low").is("resolved_at", null).limit(1);
    if (bal < LOW_LEVEL && !(open || []).length) {
      const msg = `GosentePay balance is low: UGX ${bal.toLocaleString()} (below UGX ${LOW_LEVEL.toLocaleString()}). Please fund it.`;
      await db.from("treasury_alerts").insert({ account_code: null, alert_type: "gosente_low", balance_at_alert: bal, amount_required: LOW_LEVEL, message: msg, metadata: { auto: true }, notified_at: new Date().toISOString() });
      await sms((owner as any)?.phone, msg, (owner as any)?.name || "Admin");
      try {
        await fetch(`${url}/functions/v1/send-transactional-email`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ templateName: "general-notification", recipientEmail: OWNER_EMAIL, skipSms: true, idempotencyKey: `gosente-low-${Date.now()}`, templateData: { title: "GosentePay balance is low", subject: "GosentePay balance is low", message: msg } }) });
      } catch (e) { console.error("email", e); }
      out.low_alert = true;
    } else if (bal >= LOW_LEVEL && (open || []).length) {
      await db.from("treasury_alerts").update({ resolved_at: new Date().toISOString() }).eq("alert_type", "gosente_low").is("resolved_at", null);
    }

    // 1b. Finance switch: approved withdrawals the payment company refused for a company-side reason, with the
    // wallet money already back. Sent again only when a payout account is known to hold the money; cancelled
    // after 12 hours. Each retry is a new attempt with its own reference; an unclear answer ends the retries.
    const { data: stuck, error: sErr } = await db.from("approval_requests").select("id, amount, requestedby, requestedby_name, disbursement_phone, details")
      .eq("type", "Withdrawal Request").eq("status", "Approved").eq("payout_status", "failed").eq("details->finance_switch->>state", "waiting")
      .order("created_at", { ascending: true }).limit(20);
    if (sErr) throw sErr;
    if ((stuck || []).length) {
      const [cfg, yo] = await Promise.all([loadProviderSettings(db), readYoBalances(db)]);
      let gosenteLeft = bal;
      for (const w of stuck || []) {
        const d = (w.details || {}) as Record<string, any>;
        const amount = Number(w.amount || 0);
        const name = w.requestedby_name || "Staff";
        if (switchExpired(d.finance_switch, Date.now())) {
          const { data: c } = await db.from("approval_requests").update({
            status: "Cancelled", approval_stage: "cancelled", rejection_reason: "Cancelled automatically: the payment could not be sent within 12 hours. No money left the wallet.",
            details: { ...d, finance_switch: { ...d.finance_switch, state: "expired", cleared_at: new Date().toISOString() } }, updated_at: new Date().toISOString(),
          }).eq("id", w.id).eq("status", "Approved").eq("payout_status", "failed").select("id").maybeSingle();
          if (c) {
            out.cancelled = Number(out.cancelled) + 1;
            await sms(w.disbursement_phone, `Dear ${name}, your withdrawal of UGX ${amount.toLocaleString()} was cancelled because it could not be sent within 12 hours. No money was taken from your wallet. Great Agro Coffee.`, name, "payout_confirmation");
          }
          continue;
        }
        const route = pickPayoutProvider({
          amount, gosenteEnabled: cfg.gosente.enabled, gosenteBalance: gosenteLeft, gosenteFee: gosenteWithdrawFee(amount), gosenteMax: cfg.gosente.max_amount,
          yoEnabled: cfg.yo.enabled, yoBalance: yoMoneyFor(w.disbursement_phone, yo.balances, yo.readAtMs, Date.now()), yoMax: cfg.yo.max_amount,
        });
        if (!route) continue; // no payout account holds the money yet; wait for funding
        // A saved balance can be out of date; after four refusals wait for the 12 hours rather than keep trying.
        if (Number(d.finance_switch?.attempts || 0) >= 4) continue;
        const res = await fetch(`${url}/functions/v1/disburse-approval-request`, {
          method: "POST", headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
          body: JSON.stringify({ request_id: w.id, provider: route, phone: w.disbursement_phone || "", retry: true }),
        });
        const r = await res.json().catch(() => ({}));
        out.retried = Number(out.retried) + 1;
        if (r?.ok) { out.paid = Number(out.paid) + 1; if (route === "gosente") gosenteLeft -= amount + gosenteWithdrawFee(amount); }
        else if (!r?.payout_status) {
          // Nothing was sent (for example the wallet can no longer cover it): stop retrying and stop the pause; Finance decides.
          await db.from("approval_requests").update({ details: { ...d, finance_switch: { ...d.finance_switch, state: "stopped", cleared_at: new Date().toISOString(), stop_reason: String(r?.error || "The payment could not be started").slice(0, 200) } }, updated_at: new Date().toISOString() })
            .eq("id", w.id).eq("payout_status", "failed");
        }
        if (route === "yo") break; // Yo's saved balance is only refreshed hourly; one Yo retry per pass
      }
    }

    // 2. Waiting withdrawals: cancel expired, retry the rest oldest first.
    const { data: waiting, error: wErr } = await db.from("approval_requests").select("id, amount, requestedby, details, created_at")
      .eq("type", "Withdrawal Request").eq("status", "Pending Funding").order("created_at", { ascending: true }).limit(50);
    if (wErr) throw wErr;
    for (const w of waiting || []) {
      const d = (w.details || {}) as Record<string, any>;
      const expires = Date.parse(d.funding_wait?.expires_at || "") || (Date.parse(w.created_at) + 12 * 3600_000);
      if (Date.now() >= expires) {
        const { data: c } = await db.from("approval_requests").update({ status: "Cancelled", approval_stage: "cancelled", rejection_reason: "Cancelled automatically: GosentePay was not funded within 12 hours", updated_at: new Date().toISOString() })
          .eq("id", w.id).eq("status", "Pending Funding").select("id").maybeSingle();
        if (c) {
          out.cancelled = Number(out.cancelled) + 1;
          const { data: emp } = await db.from("employees").select("name, phone").ilike("email", String(w.requestedby)).maybeSingle();
          await sms((emp as any)?.phone, `Dear ${(emp as any)?.name || "Staff"}, your withdrawal of UGX ${Number(w.amount).toLocaleString()} was cancelled because the payout account was not funded within 12 hours. No money was taken from your wallet. Great Agro Coffee.`, (emp as any)?.name || "Staff", "payout_confirmation");
        }
        continue;
      }
      const res = await fetch(`${url}/functions/v1/auto-approve-withdrawal`, {
        method: "POST", headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: w.id, recheck: true }),
      });
      const r = await res.json().catch(() => ({}));
      if (r?.decision === "approve" && r?.paid) out.paid = Number(out.paid) + 1;
      if (r?.decision === "wait") break; // not enough money yet; keep order, try again on next funding
    }
    return reply({ ok: true, balance: bal, ...out });
  } catch (e) {
    console.error("gosente-funding-queue", e);
    return reply({ ok: false, error: "Funding queue check failed" });
  }
});
