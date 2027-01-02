import { sendLovableEmail } from "npm:@lovable.dev/email-js@0.0.4";
import { gosenteStatus, interpretGosenteTxStatus } from "../_shared/gosentepay.ts";
import { resolveYoTransactionStatus } from "../_shared/yo-status.ts";
import { buildEmail, decideFailedWithdrawal, kampalaParts, type ProviderCheck, type Summary } from "./nightly-rules.ts";

const RECIPIENT = "Fauzakusa@greatpearlcoffee.com";
const WITHDRAWAL = "type.eq.Withdrawal Request,details->>request_type.eq.withdrawal";

/** Read-only question to the payment company about one exact attempt. Never sends money. */
async function askProvider(provider: string | null, reference: string, amount: number): Promise<ProviderCheck | null> {
  try {
    if (provider === "gosente") {
      const res = await gosenteStatus(reference);
      if (res.status < 200 || res.status >= 300) return null;
      const tx = res.body?.data ?? res.body;
      const matches = tx?.ref === reference && Number(tx?.amount) === Number(amount);
      const outcome = interpretGosenteTxStatus(res.body);
      return { outcome: outcome === "pending" ? "unknown" : outcome, matches, note: matches ? undefined : "The payment company has no record matching this payment" };
    }
    if (provider === "yo") {
      const user = Deno.env.get("YO_API_USERNAME"), pass = Deno.env.get("YO_API_PASSWORD");
      if (!user || !pass) return null;
      const res = await resolveYoTransactionStatus(user, pass, [reference]);
      return { outcome: res.resolvedStatus === "completed" ? "successful" : res.resolvedStatus === "failed" ? "failed" : "unknown", matches: res.checkedReference === reference };
    }
  } catch (error) {
    console.error("[nightly] provider lookup failed", reference, (error as Error)?.message);
  }
  return null;
}

/**
 * Once-a-night treasury reconciliation (woken by the hourly monitor after midnight Uganda time).
 * Returns wallet money only for a failed withdrawal the payment company itself confirms was not paid,
 * reports the balance without adjusting any figure, and emails the owner once. Never sends a payout.
 */
export async function runNightlyReconciliation(db: any, body: { dry_run?: boolean; yo_fresh?: boolean } = {}): Promise<Record<string, unknown>> {
  const json = (value: Record<string, unknown>) => value;
  const dryRun = body?.dry_run === true;
  const date = kampalaParts(new Date()).date;
  let runId: string | null = null;

  try {
    if (!dryRun) {
      // One run per Uganda night. A finished or email-uncertain night is never repeated.
      const claim = await db.from("treasury_nightly_reconciliations").insert({ run_date: date, status: "running" }).select("id").maybeSingle();
      if (claim.data) runId = claim.data.id;
      else {
        const retake = await db.from("treasury_nightly_reconciliations")
          .update({ status: "running", started_at: new Date().toISOString() })
          .eq("run_date", date)
          .or(`status.eq.failed,and(status.eq.running,started_at.lt.${new Date(Date.now() - 30 * 60000).toISOString()})`)
          .select("id").maybeSingle();
        if (!retake.data) return json({ ok: true, date, skipped: "already_done_or_running" });
        runId = retake.data.id;
      }
    }

    const summary: Summary = { date, returned: [], review: [], unconfirmed: [], failed_last_day: 0, balance: null, accounts: [], open_alerts: 0, errors: [] };

    // 1. Withdrawals marked failed that still hold the person's money.
    const failed = await db.from("approval_requests")
      .select("id, amount, requestedby, requestedby_name, payout_provider, payout_ref, payout_attempted_at, details")
      .eq("payout_status", "failed").or(WITHDRAWAL)
      .gte("payout_attempted_at", new Date(Date.now() - 90 * 86400000).toISOString())
      .order("payout_attempted_at", { ascending: true }).limit(500);
    if (failed.error) summary.errors.push("Failed withdrawals could not be read");
    const dayAgo = Date.now() - 86400000;
    for (const w of failed.data || []) {
      const details = (w.details || {}) as Record<string, any>;
      if (Date.parse(w.payout_attempted_at) >= dayAgo) summary.failed_last_day++;
      const walletReference = details.wallet_ledger_reference ? String(details.wallet_ledger_reference) : null;
      const reference = String(details.active_payout_reference || w.payout_ref || "") || null;
      const name = w.requestedby_name || w.requestedby || "Staff member";
      try {
        if (!walletReference) continue; // never secured a wallet debit under the current rules
        const debit = await db.from("ledger_entries").select("id").eq("reference", walletReference).eq("source_category", "WITHDRAWAL").limit(1);
        if (debit.error) throw new Error("wallet record could not be read");
        const debitHeld = (debit.data || []).length > 0;
        if (!debitHeld) continue;
        const part = await db.from("partial_payments").select("id").eq("source_type", "expense").eq("source_id", w.id).gt("paid_amount", 0).limit(1);
        if (part.error) throw new Error("part-payment record could not be read");
        const candidate = { provider: w.payout_provider, reference, walletReference, debitHeld, partPaid: (part.data || []).length > 0 };
        const check = reference && ["gosente", "yo"].includes(String(w.payout_provider)) && !candidate.partPaid
          ? await askProvider(w.payout_provider, reference, Number(w.amount)) : null;
        const decision = decideFailedWithdrawal(candidate, check);
        if (decision.action === "review") { summary.review.push({ name, amount: Number(w.amount), reference: reference || w.id, reason: decision.reason }); continue; }
        if (decision.action !== "return") continue;
        if (dryRun) { summary.returned.push({ name, amount: Number(w.amount), restored: 0, reference: reference! }); continue; }

        // Re-read: only the same failed attempt may be returned.
        const fresh = await db.from("approval_requests").select("payout_status, details").eq("id", w.id).maybeSingle();
        if (fresh.error || fresh.data?.payout_status !== "failed" || fresh.data?.details?.wallet_ledger_reference !== walletReference) {
          summary.review.push({ name, amount: Number(w.amount), reference: reference!, reason: "It changed while being checked; left for the next night" });
          continue;
        }
        const released = await db.rpc("release_secured_wallet_withdrawal", {
          p_ledger_reference: walletReference,
          p_reason: `Nightly reconciliation ${date}: payment company confirmed ${reference} was not paid; no payout resent`,
        });
        if (released.error || (released.data as any)?.ok !== true) {
          summary.review.push({ name, amount: Number(w.amount), reference: reference!, reason: "Confirmed not paid, but the wallet could not be restored automatically" });
          continue;
        }
        await db.from("approval_requests").update({
          details: { ...fresh.data.details, payout_verification: { status: "failed", source: "nightly_reconciliation", reference, checked_at: new Date().toISOString() }, wallet_restoration_pending: false },
        }).eq("id", w.id).eq("payout_status", "failed");
        summary.returned.push({ name, amount: Number(w.amount), restored: Number((released.data as any).restored || 0), reference: reference! });
      } catch (error) {
        summary.review.push({ name, amount: Number(w.amount), reference: reference || w.id, reason: `Could not be checked: ${(error as Error)?.message || "unknown problem"}` });
      }
    }

    // 2. Sent but not yet confirmed: reported only, never refunded or resent here.
    const waiting = await db.from("approval_requests")
      .select("id, amount, requestedby, requestedby_name, payout_provider, payout_ref, payout_attempted_at")
      .in("payout_status", ["processing", "uncertain"]).or(WITHDRAWAL)
      .lt("payout_attempted_at", new Date(Date.now() - 3600000).toISOString())
      .order("payout_attempted_at", { ascending: true }).limit(50);
    if (waiting.error) summary.errors.push("Unconfirmed withdrawals could not be read");
    for (const w of waiting.data || []) {
      summary.unconfirmed.push({ name: w.requestedby_name || w.requestedby || "Staff member", amount: Number(w.amount), reference: w.payout_ref || w.id, provider: w.payout_provider || "", since: w.payout_attempted_at });
    }

    // 3. Balance: money held against what the system accounts say. Nothing is adjusted.
    try {
      const snap = await db.rpc("treasury_reconciliation_snapshot");
      const s = snap.data as any;
      if (snap.error || !s || [s.expected, s.bank, s.yo, s.gosente].some((v) => v === null || !Number.isFinite(Number(v)))) throw new Error("balances could not be read");
      const thr = await db.from("system_settings").select("setting_value").eq("setting_key", "treasury_drift_threshold").maybeSingle();
      const threshold = Number((thr.data?.setting_value as any)?.amount ?? 50000);
      const actual = Number(s.yo) + Number(s.gosente) + Number(s.bank);
      const fresh = body?.yo_fresh === true || (s.yo_synced_at ? Date.now() - Date.parse(s.yo_synced_at) < 2 * 3600000 : false);
      summary.balance = { expected: Number(s.expected), actual, difference: actual - Number(s.expected), threshold, yo: Number(s.yo), gosente: Number(s.gosente), bank: Number(s.bank), yo_checked_at: s.yo_synced_at || null, yo_fresh: fresh };
    } catch (error) {
      summary.balance_error = (error as Error)?.message;
    }
    const accounts = await db.from("treasury_accounts").select("name, balance").eq("is_active", true).order("name");
    if (accounts.error) summary.errors.push("Account balances could not be read");
    summary.accounts = (accounts.data || []).map((a: any) => ({ name: a.name, balance: Number(a.balance) }));
    const alerts = await db.from("treasury_alerts").select("id", { count: "exact", head: true }).is("resolved_at", null);
    summary.open_alerts = alerts.count || 0;

    if (dryRun) return json({ ok: true, dry_run: true, summary });

    // 4. Email the owner once. An unclear send is recorded for review, never repeated.
    const saved = await db.from("treasury_nightly_reconciliations").update({ status: "sending", summary }).eq("id", runId).eq("status", "running").select("id").maybeSingle();
    if (saved.error || !saved.data) throw new Error("Run record could not be saved");
    try {
      const emailKey = Deno.env.get("LOVABLE_API_KEY");
      if (!emailKey) throw new Error("Email service is not configured");
      const owner = await db.from("employees").select("name").ilike("email", RECIPIENT).maybeSingle();
      const mail = buildEmail(summary, owner.data?.name || "Fauza");
      const idem = `treasury-nightly-${date}`;
      const result = await sendLovableEmail({
        to: RECIPIENT, from: "Great Agro Coffee <noreply@notify.greatpearlcoffeesystem.site>", sender_domain: "notify.greatpearlcoffeesystem.site",
        subject: mail.subject, text: mail.text, html: mail.html, purpose: "transactional", label: "treasury-nightly-reconciliation",
        idempotency_key: idem, unsubscribe_token: crypto.randomUUID(),
      }, { apiKey: emailKey, idempotencyKey: idem });
      if (result.success !== true) throw new Error("Email service did not confirm acceptance");
      await db.from("treasury_nightly_reconciliations").update({ status: "completed", completed_at: new Date().toISOString(), email_result: result }).eq("id", runId);
      return json({ ok: true, date, status: "completed", returned: summary.returned.length, review: summary.review.length });
    } catch (error) {
      await db.from("treasury_nightly_reconciliations").update({ status: "email_review", completed_at: new Date().toISOString(), email_result: { error: (error as Error)?.message || "Email outcome uncertain" } }).eq("id", runId);
      return json({ ok: false, date, status: "email_review", error: "Reconciliation finished but the email was not confirmed" });
    }
  } catch (error) {
    console.error("[nightly] failed", error);
    if (runId) await db.from("treasury_nightly_reconciliations").update({ status: "failed", summary: { error: (error as Error)?.message || String(error) } }).eq("id", runId).eq("status", "running");
    return json({ ok: false, date, error: (error as Error)?.message || "Nightly reconciliation failed" });
  }
}
