import { sendLovableEmail } from "npm:@lovable.dev/email-js@0.0.4";
import { checkHeld, FAILED_COLUMNS, readHeld, returnToWallet, WITHDRAWAL } from "./failed-withdrawals.ts";
import { buildEmail, decideFailedWithdrawal, kampalaParts, type Summary } from "./nightly-rules.ts";

const RECIPIENT = "Fauzakusa@greatpearlcoffee.com";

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
      .select(FAILED_COLUMNS)
      .eq("payout_status", "failed").or(WITHDRAWAL)
      .gte("payout_attempted_at", new Date(Date.now() - 90 * 86400000).toISOString())
      .order("payout_attempted_at", { ascending: true }).limit(500);
    if (failed.error) summary.errors.push("Failed withdrawals could not be read");
    const dayAgo = Date.now() - 86400000;
    for (const w of failed.data || []) {
      const details = (w.details || {}) as Record<string, any>;
      if (Date.parse(w.payout_attempted_at) >= dayAgo) summary.failed_last_day++;
      const reference = String(details.active_payout_reference || w.payout_ref || "") || null;
      const name = w.requestedby_name || w.requestedby || "Staff member";
      try {
        const held = await readHeld(db, w);
        if (!held) continue;
        const decision = decideFailedWithdrawal(held, await checkHeld(held));
        if (decision.action === "review") { summary.review.push({ name, amount: Number(w.amount), reference: reference || w.id, reason: decision.reason }); continue; }
        if (decision.action !== "return") continue;
        if (dryRun) { summary.returned.push({ name, amount: Number(w.amount), restored: 0, reference: reference! }); continue; }
        const out = await returnToWallet(db, held, `Nightly reconciliation ${date}: payment company confirmed ${reference} was not paid; no payout resent`, { status: "failed", source: "nightly_reconciliation" });
        if (!out.ok) {
          summary.review.push({ name, amount: Number(w.amount), reference: reference!, reason: out.code === "changed" ? "It changed while being checked; left for the next night" : "Confirmed not paid, but the wallet could not be restored automatically" });
          continue;
        }
        summary.returned.push({ name, amount: Number(w.amount), restored: out.restored, reference: reference! });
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
