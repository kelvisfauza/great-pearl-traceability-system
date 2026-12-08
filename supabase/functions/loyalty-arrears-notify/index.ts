import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireStaff } from "../_shared/internal-auth.ts";
import { loyaltyMessage, notificationOutcome } from "./messages.ts";

const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-secret" };
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const caller = await requireStaff(req, corsHeaders);
  if (caller instanceof Response) return caller;
  if (!caller.isAdmin) return reply({ ok: false, error: "Only authorized staff may dispatch reconciliation receipts." }, 403);
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !key || !publicKey) return reply({ ok: false, error: "Notification service unavailable" });
  const svc = createClient(url, key);
  const internalSecret = req.headers.get("x-internal-secret");
  const senderHeaders: Record<string, string> = { apikey: publicKey, Authorization: `Bearer ${publicKey}` };
  if (caller.internal && internalSecret) senderHeaders["x-internal-secret"] = internalSecret;
  try {
    const body = await req.json();
    if (!/^[0-9a-f-]{36}$/i.test(body.run_id || "")) return reply({ ok: false, error: "A saved reconciliation is required" });
    const { data: run, error: runError } = await svc.from("loyalty_arrears_runs").select("id,status,credited_amount,credited_recipients").eq("id", body.run_id).single();
    if (runError || !run) return reply({ ok: false, error: "Reconciliation not found" });
    // The worker never credits wallets and cannot turn on loyalty.
    if (body.preview === true) {
      const { data: receipts, error } = await svc.from("loyalty_arrears_receipts").select("employee_name,amount,period_from,period_to,ledger_reference,email_state,sms_state").eq("run_id", run.id);
      if (error) throw error;
      if (body.diagnose_senders === true) {
        if (!caller.internal || !internalSecret) return reply({ ok: false, error: "Diagnostics require the trusted worker connection" });
        // Empty bodies cannot send anything: both supported senders require a destination/content.
        const diagnostics = [];
        for (const name of ["send-sms", "send-transactional-email"]) {
          const response = await svc.functions.invoke(name, { headers: senderHeaders, body: name === "send-sms" ? { phone: "invalid", message: "", messageType: "loyalty_daily_credit" } : {} });
          const context = response.error?.context;
          let reason = "";
          if (context instanceof Response) {
            const json = await context.json().catch(() => ({}));
            reason = String(json.error || json.message || json.code || "").slice(0, 180);
          }
          diagnostics.push({ sender: name, status: context instanceof Response ? context.status : null, error_type: response.error?.name ?? null, reason });
        }
        return reply({ ok: true, run, sent: 0, diagnostics });
      }
      return reply({ ok: true, run, receipts, sent: 0 });
    }
    if (run.status !== "credited") return reply({ ok: false, error: "Wallet credits are not confirmed; nothing sent" });
    if (!caller.internal || !internalSecret) {
      const { data, error } = await svc.rpc("wake_loyalty_arrears_notices", { p_run_id: run.id });
      return reply(error ? { ok: false, error: "Could not queue the authorized confirmation worker" } : { ok: true, queued: data !== null, sent: 0 });
    }
    const results: Array<Record<string, unknown>> = [];
    for (let i = 0; i < 3; i++) {
      const { data: claimed, error: claimError } = await svc.rpc("claim_loyalty_arrears_notice", { p_run_id: run.id });
      if (claimError) throw claimError;
      const receipt = claimed?.[0];
      if (!receipt) break;
      // Destinations come only from the current employee record, never caller input.
      const { data: employee, error: employeeError } = await svc.from("employees").select("email,phone,disabled,status").eq("id", receipt.employee_id).single();
      let emailState = "skipped", smsState = "skipped";
      let emailResult: Record<string, unknown> = { reason: "Recipient unavailable" };
      let smsResult: Record<string, unknown> = { reason: "Recipient unavailable" };
      if (!employeeError && employee && employee.disabled !== true && String(employee.status).toLowerCase() === "active" && employee.email?.toLowerCase() === receipt.employee_email.toLowerCase()) {
        const message = loyaltyMessage(receipt);
        const [mail, sms] = await Promise.all([
          svc.functions.invoke("send-transactional-email", { headers: senderHeaders, body: {
            templateName: "general-notification", recipientEmail: employee.email,
            idempotencyKey: `loyalty-arrears-email-${receipt.id}`, skipSms: true,
            templateData: { subject: "Loyalty rewards credited to your wallet", title: "Loyalty rewards received", recipientName: receipt.employee_name, message },
          } }),
          employee.phone ? svc.functions.invoke("send-sms", { headers: senderHeaders, body: {
            phone: employee.phone, recipientEmail: employee.email, userName: receipt.employee_name,
            message, messageType: "loyalty_daily_credit", requestId: receipt.id,
            idempotency_key: `loyalty-arrears-sms-${receipt.id}`,
          } }) : Promise.resolve({ data: { skipped: true, reason: "No registered mobile" }, error: null }),
        ]);
        emailState = notificationOutcome("email", mail.data, mail.error);
        smsState = notificationOutcome("sms", sms.data, sms.error);
        // Retain safe delivery evidence, not mobile numbers or credentials.
        emailResult = { outcome: emailState, email_status: mail.data?.email_status ?? null, error: mail.error ? "Transport outcome uncertain" : mail.data?.error ?? null };
        smsResult = { outcome: smsState, success: sms.data?.success ?? null, provider: sms.data?.provider ?? null, queued_for_retry: sms.data?.queued_for_retry ?? false, deduplicated: sms.data?.deduplicated ?? false, error: sms.error ? "Transport outcome uncertain" : sms.data?.error ?? null };
      }
      const { error: savedError } = await svc.from("loyalty_arrears_receipts").update({ email_state: emailState, sms_state: smsState, email_result: emailResult, sms_result: smsResult }).eq("id", receipt.id).eq("email_state", "processing").eq("sms_state", "processing");
      if (savedError) throw new Error("Delivery was attempted but its saved result is uncertain; do not resend automatically.");
      results.push({ name: receipt.employee_name, amount: receipt.amount, email: emailState, sms: smsState, reference: receipt.ledger_reference });
    }
    // Small committed chunks avoid timeouts; stop immediately when the outbox drains.
    // Processing/uncertain attempts are never reclaimed or resent.
    const { data: nextRequest, error: wakeError } = await svc.rpc("wake_loyalty_arrears_notices", { p_run_id: run.id });
    if (wakeError) throw new Error("Remaining confirmations need an authorized dispatch; completed credits are unchanged.");
    return reply({ ok: true, run_id: run.id, results, next_request: nextRequest });
  } catch (error) {
    return reply({ ok: false, error: error instanceof Error ? error.message : "Notification failed" });
  }
});