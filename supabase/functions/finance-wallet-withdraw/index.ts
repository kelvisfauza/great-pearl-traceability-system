import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { yoPayout, normalizePhone } from "../_shared/yo-payments.ts";
import { gosenteWithdraw, isGosenteSuccess, interpretGosenteTxStatus } from "../_shared/gosentepay.ts";
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
const json = (b: unknown) =>
  new Response(JSON.stringify(b), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MAX_AMOUNT = 40000;
const TARGET = "finance_wallet_withdraw";

async function hash(code: string, salt: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${code}`));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!service) return json({ ok: false, error: 'Notification service is not configured.' });
    const admin = createClient(url, service);
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    if (!token) return json({ ok: false, error: "Please sign in" });
    const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: ud } = await admin.auth.getUser(token);
    const user = ud?.user;
    if (!user) return json({ ok: false, error: "Invalid session" });

    const { data: canFin } = await userClient.rpc("can_process_finance");
    if (!canFin) return json({ ok: false, error: "Only Finance can initiate wallet withdrawals" });

    const { data: me } = await admin.from("employees").select("name").ilike("email", user.email || "").maybeSingle();
    const myName = me?.name || user.email;

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const email = String(body.employeeEmail || "").trim().toLowerCase();
    if (!email) return json({ ok: false, error: "Choose an employee" });
    if (email === (user.email || "").toLowerCase()) return json({ ok: false, error: "You cannot withdraw from your own wallet" });

    const { data: emp } = await admin.from("employees").select("id, name, phone, email").ilike("email", email).maybeSingle();
    if (!emp) return json({ ok: false, error: "Employee not found" });

    if (action === "send") {
      const amount = Math.round(Number(body.amount));
      const reason = String(body.reason || "").trim().slice(0, 200);
      if (!amount || amount <= 0) return json({ ok: false, error: "Enter an amount" });
      if (amount > MAX_AMOUNT) return json({ ok: false, error: `Maximum is UGX ${MAX_AMOUNT.toLocaleString()}` });
      if (!reason) return json({ ok: false, error: "Enter a reason" });
      if (!emp.phone) return json({ ok: false, error: "Employee has no phone number on file" });
      const { data: bal } = await admin.rpc("get_user_balance_safe", { user_email: emp.email });
      const available = Number((bal as any)?.[0]?.available_balance ?? (bal as any)?.available_balance ?? (bal as any)?.[0]?.wallet_balance ?? 0);
      const { data: fee, error: feeError } = await admin.rpc("withdrawal_service_charge", { p_amount: amount });
      if (feeError) return json({ ok: false, error: "Could not calculate withdrawal charge" });
      if (available < amount + Number(fee || 0)) return json({ ok: false, error: `Insufficient wallet balance for withdrawal and charge (UGX ${available.toLocaleString()})` });

      const code = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));
      const targetId = `${emp.email.toLowerCase()}:${amount}`;
      const { data: row, error } = await admin.from("admin_approval_codes").insert({
        target_type: TARGET,
        target_id: targetId,
        requested_by: user.id,
        requested_by_email: user.email,
        code_hash: await hash(code, `${TARGET}:${targetId}`),
        phone: emp.phone,
        amount,
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      }).select("id").single();
      if (error) return json({ ok: false, error: error.message });

      await fetch(`${url}/functions/v1/send-sms`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${service}` },
        body: JSON.stringify({
          phone: emp.phone,
          message: `Great Agro Coffee: Finance (${myName}) wants to withdraw UGX ${amount.toLocaleString()} from your wallet for: ${reason}. Code: ${code}. Give this code only if you agree. Valid 10 min.`,
          userName: emp.name,
          recipientEmail: emp.email,
          messageType: "admin_approval_code",
        }),
      }).catch((e) => console.warn("sms failed", e));

      const masked = String(emp.phone).replace(/^(\+?\d{3})\d+(\d{3})$/, "$1*****$2");
      return json({ ok: true, codeId: row.id, phone: masked, payPhone: emp.phone, reason });
    }

    if (action === "verify") {
      const amount = Math.round(Number(body.amount));
      const reason = String(body.reason || "").trim().slice(0, 200);
      const code = String(body.code || "").trim();
      const method = String(body.method || "cash");
      if (!["cash", "gosentepay", "yo"].includes(method)) return json({ ok: false, error: "Choose cash, GosentePay or Yo" });
      if (!/^\d{4}$/.test(code)) return json({ ok: false, error: "Enter the 4-digit code" });
      const targetId = `${emp.email.toLowerCase()}:${amount}`;
      const { data: rows } = await admin.from("admin_approval_codes").select("*")
        .eq("target_type", TARGET).eq("target_id", targetId).eq("requested_by", user.id)
        .is("used_at", null).order("created_at", { ascending: false }).limit(1);
      const row = rows?.[0];
      if (!row) return json({ ok: false, error: "No pending code. Send a new one." });
      const payPhone = String(row.phone || "").trim();
      if (method !== "cash" && !/^(\+?256|0)?7\d{8}$/.test(payPhone.replace(/\s/g, ""))) return json({ ok: false, error: "No valid approved mobile money number" });
      if (new Date(row.expires_at).getTime() < Date.now()) return json({ ok: false, error: "Code expired. Send a new one." });
      if ((row.attempts || 0) >= 5) return json({ ok: false, error: "Too many attempts. Send a new code." });
      if ((await hash(code, `${TARGET}:${targetId}`)) !== row.code_hash) {
        await admin.from("admin_approval_codes").update({ attempts: (row.attempts || 0) + 1 }).eq("id", row.id);
        return json({ ok: false, error: "Incorrect code" });
      }
      // Lock the code first so it cannot authorize two payout attempts.
      const { data: locked } = await admin.from("admin_approval_codes")
        .update({ used_at: new Date().toISOString() }).eq("id", row.id).is("used_at", null).select("id");
      if (!locked?.length) return json({ ok: false, error: "Code already used" });

      const reference = `FIN-WD-${row.id.substring(0, 8).toUpperCase()}-${Date.now()}`;
      const methodLabel = method === "cash" ? "cash" : method === "gosentepay" ? "GosentePay" : "Yo Payments";
      const provider = method === "gosentepay" ? "gosente" : method;
      const { data: unifiedId } = await admin.rpc("get_unified_user_id", { input_email: emp.email });

      // Principal and the existing tiered charge are saved atomically before any
      // provider call. This approval code never inherits another attempt's debit.
      const { data: secured, error: secureError } = await admin.rpc("secure_wallet_withdrawal", {
        p_user_id: unifiedId || emp.id,
        p_amount: amount,
        p_provider: provider,
        p_provider_reference: reference,
        p_ledger_reference: reference,
        p_actor: user.email,
        p_description: `Finance withdrawal (${methodLabel}): ${reason}`,
        p_metadata: {
          payout_method: method,
          payout_phone: method === "cash" ? null : payPhone,
          initiated_by: myName,
          initiated_by_email: user.email,
          type: method === "cash" ? "finance_cash_withdrawal" : "finance_wallet_withdrawal",
          code_id: row.id,
        },
      });
      if (secureError || !(secured as any)?.ok) {
        await admin.from("admin_approval_codes").update({ used_at: null }).eq("id", row.id);
        return json({ ok: false, error: secureError?.message || "Wallet funds could not be secured; no provider request was sent" });
      }

      const { error: stateError } = await admin.from("admin_approval_codes").update({
        payout_reference: reference, payout_status: "processing", payout_error: null, ledger_reference: reference,
      }).eq("id", row.id);
      if (stateError) {
        await admin.rpc("release_secured_wallet_withdrawal", { p_ledger_reference: reference, p_reason: "Payout state could not be saved; no provider request was sent" });
        return json({ ok: false, error: `Payout could not be prepared: ${stateError.message}` });
      }

      let accepted = method === "cash";
      let rejected = false;
      let uncertain = false;
      let outcomeError = "";
      if (method !== "cash") {
        try {
          if (method === "gosentepay") {
            const g = await gosenteWithdraw({ phone: payPhone, amount, email: emp.email, reason: `Wallet withdrawal ${reference}`, ref: reference });
            accepted = isGosenteSuccess(g.status, g.body) && interpretGosenteTxStatus(g.body) !== "failed";
            rejected = !accepted && ((g.status >= 400 && g.status < 500) || interpretGosenteTxStatus(g.body) === "failed");
            uncertain = !accepted && !rejected;
            if (!accepted) outcomeError = String(g.body?.message || g.body?.data?.message || `GosentePay error ${g.status}`);
          } else {
            const y = await yoPayout({ phone: normalizePhone(payPhone), amount, narrative: `Wallet withdrawal ${reference}`, privateRef: reference, unclear: "throw" });
            const pendingAuthorization = /StatusCode:\s*-22/.test(String(y.statusMessage || y.errorMessage || ""));
            accepted = y.success || pendingAuthorization;
            rejected = !accepted;
            if (!accepted) outcomeError = y.errorMessage || y.statusMessage || "Yo payout failed";
          }
        } catch (e) {
          uncertain = true;
          outcomeError = (e as Error).message;
        }
      }

      if (rejected) {
        const { data: released, error: releaseError } = await admin.rpc("release_secured_wallet_withdrawal", {
          p_ledger_reference: reference, p_reason: "Provider explicitly rejected the Finance withdrawal; no payout was resent",
        });
        const releaseFailed = releaseError || !(released as any)?.ok;
        await admin.from("admin_approval_codes").update({
          payout_status: "failed", payout_error: releaseFailed ? "Provider rejected the payout but wallet restoration needs review" : outcomeError,
        }).eq("id", row.id);
        return json({ ok: false, payout_status: "failed", error: releaseFailed
          ? "Provider rejected the payout, but wallet restoration could not be confirmed. Do not retry; Finance must review it."
          : `Money was not sent. Principal and charge were returned. Start a new approved withdrawal if still needed. ${outcomeError}` });
      }

      if (uncertain) {
        const message = `Provider outcome is uncertain. Principal and charge remain secured; do not retry. Reconcile reference ${reference}. ${outcomeError}`;
        await admin.from("admin_approval_codes").update({ payout_status: "uncertain", payout_error: message }).eq("id", row.id);
        await admin.from("audit_logs").insert({
          action: "finance_wallet_withdrawal_uncertain", table_name: "admin_approval_codes", record_id: row.id,
          performed_by: user.email, reason, record_data: { employee: emp.email, amount, method, reference, outcomeError },
        } as any).then(() => {}, () => {});
        return json({ ok: false, payout_status: "uncertain", reference, error: message });
      }

      await admin.from("admin_approval_codes").update({ payout_status: method === "cash" ? "cash_disbursed" : "sent", payout_error: null }).eq("id", row.id);
      if (method === "cash") try {
        await admin.rpc("record_treasury_entry", {
          p_amount: amount, p_category: "withdrawal", p_channel: "cash",
          p_description: `Finance cash withdrawal from ${emp.name}: ${reason}`,
          p_direction: "credit",
          p_metadata: { type: "finance_cash_withdrawal", code_id: row.id },
          p_performed_by: myName, p_reference: reference,
          p_related_user_email: emp.email, p_related_user_name: emp.name,
        });
      } catch (e) { console.warn("treasury", e); }

      await admin.from("audit_logs").insert({
        action: "finance_wallet_withdrawal", table_name: "ledger_entries", record_id: reference,
        performed_by: user.email, reason, new_values: { employee: emp.email, amount, method, payPhone, service_fee: Number((secured as any).service_fee || 0) },
      } as any).then(() => {}, () => {});

      await fetch(`${url}/functions/v1/send-sms`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${service}` },
        body: JSON.stringify({
          phone: emp.phone,
          message: `Great Agro Coffee: UGX ${amount.toLocaleString()} withdrawn from your wallet by Finance (${myName}) for ${reason}, paid by ${methodLabel}${method === "cash" ? "" : ` to ${payPhone}`}. Ref ${reference}.`,
          userName: emp.name, recipientEmail: emp.email, messageType: "withdrawal_confirmation",
        }),
      }).catch(() => {});

      return json({ ok: true, reference });
    }
    return json({ ok: false, error: "Unknown action" });
  } catch (e) {
    return json({ ok: false, error: (e as Error).message });
  }
});
