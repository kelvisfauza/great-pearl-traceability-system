import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { gosenteStatus, interpretGosenteTxStatus } from "../_shared/gosentepay.ts";
import { resolveYoTransactionStatus } from "../_shared/yo-status.ts";
import { decideManualReturn, type FailedWithdrawal, type ProviderCheck } from "./nightly-rules.ts";

export const WITHDRAWAL = "type.eq.Withdrawal Request,details->>request_type.eq.withdrawal";
export const FAILED_COLUMNS = "id, amount, requestedby, requestedby_name, payout_provider, payout_ref, payout_attempted_at, payout_error, details";
const CHECKABLE = ["gosente", "yo"];

/** Read-only question to the payment company about one exact attempt. Never sends money. */
export async function askProvider(provider: string | null, reference: string, amount: number): Promise<ProviderCheck | null> {
  try {
    if (provider === "gosente") {
      const res = await gosenteStatus(reference);
      // A plain "not found" is an answer; any other refusal means we could not ask properly.
      if (res.status === 404) return { outcome: "unknown", matches: false, note: "The payment company has no record matching this payment" };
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
    console.error("[failed-withdrawals] provider lookup failed", reference, (error as Error)?.message);
  }
  return null;
}

export type HeldWithdrawal = FailedWithdrawal & {
  id: string; name: string; email: string | null; amount: number; attemptedAt: string | null; savedReason: string | null;
};

/** A failed withdrawal whose wallet debit is still held, or null when nothing is held for it. */
export async function readHeld(db: any, row: any): Promise<HeldWithdrawal | null> {
  const details = (row.details || {}) as Record<string, any>;
  const walletReference = details.wallet_ledger_reference ? String(details.wallet_ledger_reference) : null;
  if (!walletReference) return null; // never secured a wallet debit under the current rules
  const debit = await db.from("ledger_entries").select("id").eq("reference", walletReference).eq("source_category", "WITHDRAWAL").limit(1);
  if (debit.error) throw new Error("wallet record could not be read");
  if (!(debit.data || []).length) return null;
  const part = await db.from("partial_payments").select("id").eq("source_type", "expense").eq("source_id", row.id).gt("paid_amount", 0).limit(1);
  if (part.error) throw new Error("part-payment record could not be read");
  return {
    id: row.id, name: row.requestedby_name || row.requestedby || "Staff member", email: row.requestedby || null, amount: Number(row.amount),
    provider: row.payout_provider, reference: String(details.active_payout_reference || row.payout_ref || "") || null, walletReference,
    debitHeld: true, partPaid: (part.data || []).length > 0, attemptedAt: row.payout_attempted_at || null, savedReason: row.payout_error || null,
  };
}

export async function checkHeld(w: HeldWithdrawal): Promise<ProviderCheck | null> {
  return w.reference && CHECKABLE.includes(String(w.provider)) && !w.partPaid ? await askProvider(w.provider, w.reference, w.amount) : null;
}

/**
 * Gives one failed attempt's amount and charge back to the wallet, once. Only the same failed attempt is returned;
 * no payout is sent or resent.
 */
export async function returnToWallet(db: any, w: HeldWithdrawal, reason: string, verification: Record<string, unknown>):
  Promise<{ ok: true; restored: number } | { ok: false; code: "changed" | "restore_failed" }> {
  const fresh = await db.from("approval_requests").select("payout_status, details").eq("id", w.id).maybeSingle();
  if (fresh.error || fresh.data?.payout_status !== "failed" || fresh.data?.details?.wallet_ledger_reference !== w.walletReference) return { ok: false, code: "changed" };
  const released = await db.rpc("release_secured_wallet_withdrawal", { p_ledger_reference: w.walletReference, p_reason: reason.slice(0, 500) });
  if (released.error || (released.data as any)?.ok !== true) return { ok: false, code: "restore_failed" };
  await db.from("approval_requests").update({
    details: { ...fresh.data.details, payout_verification: { ...verification, reference: w.reference, checked_at: new Date().toISOString() }, wallet_restoration_pending: false },
  }).eq("id", w.id).eq("payout_status", "failed");
  return { ok: true, restored: Number((released.data as any).restored || 0) };
}

async function heldRows(db: any) {
  const failed = await db.from("approval_requests").select(FAILED_COLUMNS)
    .eq("payout_status", "failed").or(WITHDRAWAL)
    .gte("payout_attempted_at", new Date(Date.now() - 90 * 86400000).toISOString())
    .order("payout_attempted_at", { ascending: true }).limit(500);
  if (failed.error) throw new Error("Failed withdrawals could not be read");
  return failed.data || [];
}

/** The Treasury list: failed withdrawals still holding money, each with the payment company's answer right now. */
export async function listFailedWithdrawals(db: any) {
  const items: Array<Record<string, unknown>> = [];
  for (const row of await heldRows(db)) {
    try {
      const w = await readHeld(db, row);
      if (!w) continue;
      const decision = decideManualReturn(w, await checkHeld(w));
      const fee = await db.from("ledger_entries").select("amount").eq("reference", `${w.walletReference}-FEE`).limit(1);
      items.push({
        id: w.id, name: w.name, amount: w.amount, charge: Math.abs(Number(fee.data?.[0]?.amount || 0)), provider: w.provider || "", reference: w.reference || "",
        attempted_at: w.attemptedAt, saved_reason: w.savedReason ? String(w.savedReason).slice(0, 300) : null,
        state: decision.state, can_return: decision.canReturn, note: decision.note,
      });
    } catch (error) {
      items.push({ id: row.id, name: row.requestedby_name || row.requestedby || "Staff member", amount: Number(row.amount), charge: 0, provider: row.payout_provider || "", reference: row.payout_ref || "",
        attempted_at: row.payout_attempted_at, saved_reason: null, state: "unreachable", can_return: false, note: `Could not be checked: ${(error as Error)?.message || "unknown problem"}` });
    }
  }
  return { ok: true, items };
}

/** The signed-in administrator making a Treasury correction, or null for anyone else (schedulers included). */
export async function administratorCaller(req: Request): Promise<{ email: string } | null> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token || token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return null;
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
    auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user?.email) return null;
  const admin = await client.rpc("is_current_user_admin");
  return admin.data === true ? { email: data.user.email } : null;
}

/** An administrator returns one failed withdrawal from Treasury, under the same checks the midnight run uses. */
export async function returnFailedWithdrawal(db: any, caller: { email: string }, requestId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) return { ok: false, error: "Unknown withdrawal" };
  const found = await db.from("approval_requests").select(FAILED_COLUMNS).eq("id", requestId).eq("payout_status", "failed").or(WITHDRAWAL).maybeSingle();
  if (found.error) return { ok: false, error: "The withdrawal could not be read. Try again" };
  if (!found.data) return { ok: false, error: "This withdrawal is no longer marked failed" };
  if (String(found.data.requestedby || "").toLowerCase() === caller.email.toLowerCase()) return { ok: false, error: "You cannot return your own withdrawal. Another administrator must do it" };
  let w: HeldWithdrawal | null;
  try { w = await readHeld(db, found.data); } catch { return { ok: false, error: "The wallet record could not be read. Try again" }; }
  if (!w) return { ok: true, already_returned: true, restored: 0 };
  const decision = decideManualReturn(w, await checkHeld(w));
  if (!decision.canReturn) return { ok: false, error: decision.note, state: decision.state };
  const out = await returnToWallet(db, w, `Returned in Treasury by ${caller.email}: payment company confirmed ${w.reference} was not paid; no payout resent`,
    { status: "failed", source: "treasury_admin_return", returned_by: caller.email });
  if (!out.ok) return { ok: false, error: out.code === "changed" ? "This withdrawal changed while it was being checked. Refresh the list" : "The wallet could not be restored. Nothing was changed" };
  const audit = await db.from("audit_logs").insert({
    action: "FAILED_WITHDRAWAL_RETURNED_BY_ADMIN", table_name: "approval_requests", record_id: w.id, performed_by: caller.email, department: "Admin",
    reason: "Payment company confirmed it was not paid",
    record_data: { employee: w.name, amount: w.amount, restored: out.restored, provider: w.provider, payout_reference: w.reference, wallet_reference: w.walletReference, provider_answer: decision.state },
  });
  if (audit.error) console.error("[failed-withdrawals] audit not saved", w.id, audit.error.message);
  const alert = await db.from("treasury_alerts").update({ resolved_at: new Date().toISOString() }).eq("alert_type", "withdrawal_failed").eq("reference", w.id).is("resolved_at", null);
  if (alert.error) console.error("[failed-withdrawals] alert not closed", w.id, alert.error.message);
  return { ok: true, restored: out.restored, name: w.name };
}
