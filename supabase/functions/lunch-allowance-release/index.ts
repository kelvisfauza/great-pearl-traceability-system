// Finance release of an Admin-approved lunch allowance list.
// Pays each person straight to their phone through GosentePay, drawing from
// the Operations treasury account. Each paid allowance is shown in the staff
// wallet statement as a credit and an immediate matching payout (net zero).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { treasuryReserve, treasuryRelease } from "../_shared/treasury.ts";
import { gosenteWithdraw, isGosenteSuccess, reverseGosentePayout } from "../_shared/gosentepay.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401, headers: corsHeaders });

  const userClient = createClient(url, anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: u, error: uErr } = await userClient.auth.getUser(token);
  if (uErr || !u?.user) return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401, headers: corsHeaders });
  const { data: canFinance } = await userClient.rpc("can_approve_finance");
  if (canFinance !== true) return json({ ok: false, error: "Only Finance can release lunch allowances" });
  const { data: me } = await userClient.rpc("get_current_employee");
  const meRow = Array.isArray(me) ? me[0] : me;
  if (!meRow?.email || meRow.disabled || meRow.status !== "Active") return json({ ok: false, error: "Your staff account is not active" });

  let batchId = "";
  try { batchId = String((await req.json())?.batch_id ?? ""); } catch { /* invalid */ }
  if (!/^[0-9a-f-]{36}$/i.test(batchId)) return json({ ok: false, error: "Invalid list" });

  const svc = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: claim, error: cErr } = await svc.rpc("claim_lunch_allowance_release", { p_batch_id: batchId, p_finance_email: meRow.email });
  if (cErr) return json({ ok: false, error: cErr.message });
  if (!(claim as any)?.ok) return json(claim);

  // Wallet pass-through: credit then immediate payout, both marked internal so the
  // Operations draw above stays the only treasury movement (no double counting).
  const recordPassThrough = async (it: any, amount: number, ref: string) => {
    try {
      const { data: uid } = await svc.rpc("get_unified_user_id", { input_email: it.employee_email });
      if (!uid) return;
      const base = { type: "internal_transfer_credit", subtype: "lunch_allowance_passthrough", bypass_treasury_accounts: true, bypass_treasury_check: true, lunch_allowance_item_id: it.id, batch_id: batchId, phone: it.phone, provider_ref: ref };
      await svc.from("ledger_entries").insert([
        { user_id: String(uid), entry_type: "DEPOSIT", amount, source_category: "ALLOWANCE", reference: `LUNCH-IN-${it.id}`, metadata: { ...base, description: "Lunch allowance received" } },
        { user_id: String(uid), entry_type: "WITHDRAWAL", amount: -amount, source_category: "WITHDRAWAL", reference: `LUNCH-OUT-${it.id}`, metadata: { ...base, description: `Lunch allowance sent to ${it.phone}` } },
      ]);
    } catch (e) { console.error("lunch passthrough record failed", e); }
  };

  const { data: items } = await svc.from("lunch_allowance_items").select("*").eq("batch_id", batchId).eq("status", "pending");
  let sent = 0, failed = 0;
  for (const it of items ?? []) {
    const amount = Number(it.amount);
    const reference = `LUNCH-${it.id}`;
    const fail = async (error: string) => {
      failed++;
      await svc.from("lunch_allowance_items").update({ status: "failed", error, updated_at: new Date().toISOString() }).eq("id", it.id);
    };
    const reserved = await treasuryReserve({
      account: "operations", amount, reference,
      description: `Lunch allowance — ${it.employee_name}`,
      email: it.employee_email, name: it.employee_name, performedBy: meRow.email,
      metadata: { lunch_allowance_item_id: it.id, batch_id: batchId },
    });
    if (!reserved.ok) { await fail(reserved.error || "Operations account cannot cover this payment"); continue; }
    const ref = `LA${String(it.id).replace(/-/g, "").slice(0, 24)}`;
    try {
      const { status, body } = await gosenteWithdraw({
        phone: it.phone, amount, email: it.employee_email || "system@greatagrocoffee.com",
        reason: `Lunch allowance ${it.employee_name}`, ref,
      });
      if (isGosenteSuccess(status, body)) {
        sent++;
        await recordPassThrough(it, amount, ref);
        await svc.from("lunch_allowance_items").update({ status: "sent", provider_ref: ref, sent_at: new Date().toISOString(), error: null, updated_at: new Date().toISOString() }).eq("id", it.id);
        continue;
      }
      const inner = body?.data ?? body;
      await reverseGosentePayout(ref, "Lunch allowance payout rejected");
      await treasuryRelease({ account: "operations", amount, reference, description: `Lunch allowance failed — returned (${it.employee_name})`, performedBy: meRow.email });
      await fail(String(inner?.message ?? body?.message ?? `GosentePay rejected the payout (${status})`).slice(0, 300));
    } catch (e) {
      // Outcome unknown: keep the money reserved and do not resend automatically.
      failed++;
      await svc.from("lunch_allowance_items").update({ status: "uncertain", provider_ref: ref, error: String(e instanceof Error ? e.message : e).slice(0, 300), updated_at: new Date().toISOString() }).eq("id", it.id);
    }
  }
  const finalStatus = failed === 0 ? "completed" : sent === 0 ? "failed" : "partial";
  await svc.from("lunch_allowance_batches").update({ status: finalStatus, updated_at: new Date().toISOString() }).eq("id", batchId);
  await svc.from("audit_logs").insert({ action: "lunch_allowance_released", table_name: "lunch_allowance_batches", record_id: batchId, performed_by: meRow.email, new_values: { sent, failed } });
  return json({ ok: true, sent, failed, status: finalStatus });
});
