import { readAutomationControls } from "../_shared/automation-controls.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { requireStaff } from "../_shared/internal-auth.ts";
import { gosenteWithdrawFee } from "../_shared/gosentepay-fees.ts";
import { loadProviderSettings } from "../_shared/provider-settings.ts";
import { pickPayoutProvider, readYoBalances, yoMoneyFor, YO_PAYOUT_FEE_ROOM } from "../_shared/finance-switch.ts";
import { availableForCurrentRequest, evaluateWithdrawalAutoApproval, TRANSFER_CATEGORIES, isUnconfirmedPoints, latestSalaryPay, salaryAutoRoom, salaryStillHeld, SALARY_RULE_DAYS, SALARY_SAME_PAY_DAYS } from "../_shared/withdrawal-auto-approval.ts";

const reply = (body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const OWNER_EMAIL = "fauzakusa@greatpearlcoffee.com";
const AUTO = "AUTO System approval";
const GOSENTE_SHORT = "Not enough money on GosentePay";
const FUNDING_WAIT_HOURS = 12;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const caller = await requireStaff(req, corsHeaders);
    if (caller instanceof Response) return caller;
    if (!caller.internal && !caller.isAdmin) return reply({ ok: false, error: "Automatic review starts on its own after you submit." });
    const parsed = z.object({ requestId: z.string().uuid(), recheck: z.boolean().optional() }).safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return reply({ ok: false, error: "Choose a saved withdrawal request." });
    const url = Deno.env.get("SUPABASE_URL")!;
    const svcKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const db = createClient(url, svcKey);
    const { requestId, recheck = false } = parsed.data;

    const { data: r } = await db.from("approval_requests").select("*").eq("id", requestId).maybeSingle();
    if (!r) return reply({ ok: false, error: "Request not found" });
    const details = (r.details || {}) as Record<string, any>;
    if (!caller.internal && String(r.requestedby || "").toLowerCase() === caller.email) return reply({ ok: false, error: "You cannot review your own request" });
    if (r.type !== "Withdrawal Request" || details.request_type !== "withdrawal") return reply({ ok: false, error: "Not a wallet withdrawal" });
    const waiting = r.status === "Pending Funding";
    if (waiting && !recheck) return reply({ ok: true, decision: "wait", message: "Waiting for GosentePay funding" });
    if ((r.status !== "Pending Admin" && !waiting) || (details.auto_review && !recheck)) return reply({ ok: true, decision: "manual", message: "Already reviewed" });
    if (!recheck && !waiting && Date.now() - new Date(r.created_at).getTime() > 15 * 60_000) return reply({ ok: true, decision: "manual", message: "Too old for automatic review" });

    const controls = await readAutomationControls(db);
    if (!controls.withdrawalAuto) {
      await db.from("approval_requests").update({ details: { ...details, auto_review: { decision: "manual", reasons: ["Automatic approval is turned off in Settings"], checked_at: new Date().toISOString() } } }).eq("id", requestId);
      return reply({ ok: true, decision: "manual", message: "Automatic approval is turned off" });
    }
    const amount = Number(r.amount || 0);
    const email = String(r.requestedby || "").toLowerCase();
    const userId = String(details.user_id || "");
    const since = new Date(Date.now() - controls.sourceDays * 86400_000).toISOString();
    const dayStart = new Date(new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10) + "T00:00:00+03:00").toISOString();

    const [{ data: fee }, { data: bal }, { data: credits }, { data: today }, { data: gp }, { data: emp }] = await Promise.all([
      db.rpc("withdrawal_service_charge", { p_amount: amount }),
      db.rpc("get_user_balance_safe", { user_email: email }),
      db.from("ledger_entries").select("amount, source_category, entry_type, created_at, metadata").eq("user_id", userId).gte("created_at", since).order("created_at", { ascending: true }).limit(2000),
      db.from("approval_requests").select("id, status, admin_approved_by, finance_approved_by, details").eq("type", "Withdrawal Request").ilike("requestedby", email).gte("created_at", dayStart).neq("id", requestId),
      db.from("gosentepay_balance").select("balance").limit(1).maybeSingle(),
      db.from("employees").select("name, phone, wallet_frozen, wallet_locked_amount, status, disabled").ilike("email", email).maybeSingle(),
    ]);
    const todayStr = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
    const workSince = new Date(Date.now() - 30 * 86400_000).toISOString();
    const [{ data: lastLogin }, { data: lastAtt }, { data: leaves }, { data: susp }] = await Promise.all([
      db.from("employee_login_tracker").select("created_at").ilike("employee_email", email).gte("created_at", workSince).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("attendance_time_records").select("created_at").ilike("employee_email", email).not("arrival_time", "is", null).gte("created_at", workSince).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("approval_requests").select("details").eq("type", "leave").eq("status", "approved").ilike("requestedby", email).limit(50),
      db.from("employee_suspensions").select("status, end_date, lifted_at").ilike("employee_email", email).is("lifted_at", null).limit(20),
    ]);
    const lastWork = [lastLogin?.created_at, lastAtt?.created_at].filter(Boolean).map((t: any) => new Date(t).getTime());
    const daysSinceLastWork = lastWork.length ? (Date.now() - Math.max(...lastWork)) / 86400_000 : null;
    const onLeave = (leaves || []).some((l: any) => l.details?.start_date <= todayStr && todayStr <= (l.details?.end_date || ""));
    const suspended = (susp || []).some((x: any) => !/lift|ended|cancel/i.test(String(x.status || "")) && (!x.end_date || x.end_date >= todayStr));
    // Money received that can still be in the wallet: any later withdrawal or charge counts as using it up first.
    const stillHeld = (pred: (c: any) => boolean) => {
      let left = 0;
      for (const c of credits || []) {
        const a = Number(c.amount || 0);
        if (a > 0 && pred(c)) left += a; else if (a < 0) left = Math.max(0, left + a);
      }
      return left;
    };
    const credit = stillHeld;
    const activeToday = (today || []).filter((t: any) => !/reject|cancel/i.test(String(t.status)));
    const otherToday = activeToday.length;
    const automaticToday = activeToday.filter((t: any) =>
      t.admin_approved_by === AUTO || t.finance_approved_by === AUTO || t.details?.auto_review?.decision === "approve"
    ).length;
    const chg = Number(fee || 0);
    // Salary rule: half (Settings) of the latest salary paid into the wallet may go out without approval.
    // A failed read leaves the allowance at zero, so the request simply follows the small-amount rule.
    let salary: { total: number; since: string; room: number; held: number; used: number } | null = null;
    if (controls.salaryAuto && userId) {
      const lookback = new Date(Date.now() - (SALARY_RULE_DAYS + SALARY_SAME_PAY_DAYS) * 86400_000).toISOString();
      const { data: pays, error: payErr } = await db.from("ledger_entries").select("amount, source_category, reference, created_at")
        .eq("user_id", userId).eq("source_category", "SALARY").like("reference", "SAL-%").gte("created_at", lookback).limit(50);
      const pay = payErr ? null : latestSalaryPay(pays || [], Date.now());
      if (pay) {
        const [{ data: moves, error: moveErr }, { data: sincePay, error: reqErr }] = await Promise.all([
          db.from("ledger_entries").select("amount, source_category, reference, created_at").eq("user_id", userId).gte("created_at", pay.since).order("created_at", { ascending: true }).limit(2000),
          db.from("approval_requests").select("amount, status, admin_approved_by, finance_approved_by, details").eq("type", "Withdrawal Request").ilike("requestedby", email).gte("created_at", pay.since).neq("id", requestId).limit(500),
        ]);
        if (!moveErr && !reqErr && (moves || []).length < 2000) {
          const used = (sincePay || []).filter((t: any) => !/reject|cancel|fail|expire/i.test(String(t.status)) &&
            (t.admin_approved_by === AUTO || t.finance_approved_by === AUTO || t.details?.auto_review?.decision === "approve"))
            .reduce((n: number, t: any) => n + Number(t.amount || 0), 0);
          salary = { total: pay.total, since: pay.since, used, room: salaryAutoRoom(pay.total, controls.salaryPercent, used), held: salaryStillHeld(moves || []) };
        }
      }
    }
    // Finance switch: GosentePay pays when it has the money; when it is short and Yo is known to hold enough
    // for this phone's network, the payment goes to Yo instead. Neither: the request waits for funding.
    const payPhone = String(r.disbursement_phone || (emp as any)?.phone || "");
    const gosenteBalance = Number((gp as any)?.balance || 0);
    let route: "gosente" | "yo" | null = gosenteBalance >= amount + gosenteWithdrawFee(amount) ? "gosente" : null;
    if (controls.financeSwitch) {
      const [cfg, yo] = await Promise.all([loadProviderSettings(db), readYoBalances(db)]);
      route = pickPayoutProvider({
        amount, gosenteEnabled: cfg.gosente.enabled, gosenteBalance, gosenteFee: gosenteWithdrawFee(amount), gosenteMax: cfg.gosente.max_amount,
        yoEnabled: cfg.yo.enabled, yoBalance: yoMoneyFor(payPhone, yo.balances, yo.readAtMs, Date.now()), yoMax: cfg.yo.max_amount,
      });
    }
    const reportedAvailable = (bal as any)?.[0]?.available_balance;
    const availableBalance = reportedAvailable === null || reportedAvailable === undefined
      ? Number((bal as any)?.[0]?.wallet_balance ?? 0)
      : availableForCurrentRequest(Number(reportedAvailable), amount);
    const d = evaluateWithdrawalAutoApproval({
      amount, fee: chg, channel: String(details.payment_channel || ""),
      walletBalance: Number((bal as any)?.[0]?.wallet_balance || 0),
      availableBalance,
      recentTransferIn: credit(c => TRANSFER_CATEGORIES.includes(c.source_category)),
      recentUnconfirmedPoints: credit(isUnconfirmedPoints),
      otherWithdrawalsToday: otherToday,
      automaticWithdrawalsToday: automaticToday,
      // A chosen route already has the money; no route reads as "not enough money" and the request waits.
      payoutBalance: route ? amount + YO_PAYOUT_FEE_ROOM : 0, payoutFee: route ? YO_PAYOUT_FEE_ROOM : gosenteWithdrawFee(amount),
      walletFrozen: !!(emp as any)?.wallet_frozen,
      lockedAmount: Number((emp as any)?.wallet_locked_amount || 0),
      employeeActive: !!emp && (emp as any).status === "Active" && !(emp as any).disabled,
      onLeave, suspended, daysSinceLastWork,
      limit: controls.withdrawalLimit, workDays: controls.workDays, maxPerDay: controls.maxPerDay,
      salaryRoom: salary?.room ?? 0, salaryHeld: salary?.held ?? 0,
    });
    const review = { decision: d.decision, reasons: d.reasons, checked_at: new Date().toISOString(), fee: chg, other_withdrawals_today: otherToday, automatic_withdrawals_today: automaticToday, rechecked: recheck || undefined, route: route || undefined,
      salary_rule: salary ? { salary_paid: salary.total, paid_since: salary.since, percent: controls.salaryPercent, automatic_since_pay: salary.used, allowance_left: salary.room, salary_still_in_wallet: salary.held, used: d.decision === "approve" && amount > controls.withdrawalLimit } : undefined };
    const name = (emp as any)?.name || r.requestedby_name || "Staff";
    const sms = async (phone: string | null | undefined, message: string, userName: string, messageType = "payout_confirmation") => {
      if (!phone) return;
      try { await db.functions.invoke("send-sms", { body: { phone, message, userName, messageType, department: "Finance", requestId } }); } catch (e) { console.error("sms", e); }
    };
    const notifyOwner = async (message: string) => {
      const { data: o } = await db.from("employees").select("name, phone").ilike("email", OWNER_EMAIL).maybeSingle();
      await sms((o as any)?.phone, message, (o as any)?.name || "Admin", "treasury_alert");
    };
    await db.from("audit_logs").insert({ action: `AUTO_WITHDRAWAL_${d.decision.toUpperCase()}`, table_name: "approval_requests", record_id: requestId, performed_by: AUTO, reason: d.reasons.join("; ") || null, record_data: { amount, email, ...review } });

    if (d.decision === "reject") {
      const why = d.reasons.join("; ");
      await db.from("approval_requests").update({ status: "Rejected", approval_stage: "rejected", rejection_reason: `Automatic check: ${why}`, details: { ...details, auto_review: review }, updated_at: new Date().toISOString() }).eq("id", requestId).eq("status", r.status);
      await sms((emp as any)?.phone, `Dear ${name}, your withdrawal of UGX ${amount.toLocaleString()} was declined: money received from a fellow employee cannot be withdrawn. Great Agro Coffee.`, name);
      await notifyOwner(`Auto-check REJECTED ${name}'s withdrawal UGX ${amount.toLocaleString()}: ${why}.`);
      return reply({ ok: true, decision: "reject", message: why });
    }
    const onlyFunding = d.decision === "manual" && d.reasons.length === 1 && d.reasons[0] === GOSENTE_SHORT;
    if (onlyFunding) {
      if (waiting) return reply({ ok: true, decision: "wait", message: "Still waiting for GosentePay funding" });
      const expires = new Date(Date.now() + FUNDING_WAIT_HOURS * 3600_000).toISOString();
      const { data: held } = await db.from("approval_requests").update({
        status: "Pending Funding", details: { ...details, auto_review: review, funding_wait: { since: new Date().toISOString(), expires_at: expires } }, updated_at: new Date().toISOString(),
      }).eq("id", requestId).eq("status", "Pending Admin").select("id").maybeSingle();
      if (!held) return reply({ ok: true, decision: "manual", message: "Already being handled" });
      await sms((emp as any)?.phone, `Dear ${name}, your withdrawal of UGX ${amount.toLocaleString()} is accepted and will be sent as soon as the payout account is funded. If not sent within ${FUNDING_WAIT_HOURS} hours it will be cancelled and your money stays in your wallet. Great Agro Coffee.`, name);
      await notifyOwner(`GosentePay needs funding: ${name}'s withdrawal UGX ${amount.toLocaleString()} is waiting and will be sent automatically once funded. Cancels in ${FUNDING_WAIT_HOURS}h.`);
      return reply({ ok: true, decision: "wait", message: "Waiting for GosentePay funding" });
    }
    if (d.decision === "manual") {
      await db.from("approval_requests").update({ status: "Pending Admin", details: { ...details, auto_review: review } }).eq("id", requestId).eq("status", r.status);
      if (d.watch) await notifyOwner(`Watch: ${name} requested UGX ${amount.toLocaleString()}, withdrawal number ${otherToday + 1} today. Sent for normal approval.`);
      return reply({ ok: true, decision: "manual", message: d.reasons.join("; ") });
    }

    const now = new Date().toISOString();
    const { data: claimed } = await db.from("approval_requests").update({
      status: "Approved", approval_stage: "approved", admin_approved: true, finance_approved: true,
      admin_approved_by: AUTO, finance_approved_by: AUTO, admin_approved_at: now, finance_approved_at: now,
      details: { ...details, auto_review: review }, updated_at: now,
    }).eq("id", requestId).eq("status", r.status).select("id").maybeSingle();
    if (!claimed) return reply({ ok: true, decision: "manual", message: "Already being handled" });

    const res = await fetch(`${url}/functions/v1/disburse-approval-request`, {
      method: "POST", headers: { Authorization: `Bearer ${svcKey}`, apikey: svcKey, "Content-Type": "application/json" },
      body: JSON.stringify({ request_id: requestId, provider: route || "gosente", phone: payPhone }),
    });
    const out = await res.json().catch(() => ({}));
    if (out?.ok) {
      await notifyOwner(`Auto-approved: ${name} withdrawal UGX ${amount.toLocaleString()} + charge UGX ${chg.toLocaleString()} sent via ${route === "yo" ? "Yo Payments" : "GosentePay"}${out?.yo_approval ? `; waiting for ${out.yo_approval.sent_to_name || "an administrator"} to approve on Yo Payments` : " for provider confirmation"}. Ref ${out.payout_ref}.`);
      return reply({ ok: true, decision: "approve", paid: true, ref: out.payout_ref });
    }
    if (out?.payout_status === "uncertain") {
      await notifyOwner(`Auto-approved ${name} withdrawal UGX ${amount.toLocaleString()}, but the payment outcome is uncertain. Wallet funds remain secured; do not retry. Ref ${out?.payout_ref || requestId}.`);
      return reply({ ok: true, decision: "approve", paid: false, payout_status: "uncertain", message: "Provider outcome uncertain; reconciliation required before any further action" });
    }
    if (!out?.payout_status) {
      // Nothing was sent: the release was refused before any provider request. Save the reason
      // so Finance sees why an approved request has no payment, instead of a silent stall.
      const why = String(out?.error || "The payment could not be started").slice(0, 300);
      await db.from("approval_requests").update({ payout_error: why, updated_at: new Date().toISOString() }).eq("id", requestId).is("payout_status", null);
      await notifyOwner(`Auto-approved ${name} withdrawal UGX ${amount.toLocaleString()} was NOT sent: ${why.slice(0, 90)}. Finance must review.`);
      return reply({ ok: true, decision: "approve", paid: false, message: why });
    }
    await notifyOwner(`Auto-approved ${name} withdrawal UGX ${amount.toLocaleString()} but the payout was refused (${String(out?.error || "").slice(0, 60)}). ${out?.finance_switch_waiting ? "The system will retry it; new withdrawals are paused meanwhile." : "Finance may retry after checking the wallet refund."}`);
    return reply({ ok: true, decision: "approve", paid: false, message: out?.error || "Confirmed payout failure; Finance will review" });
  } catch (e) {
    console.error("auto-approve-withdrawal", e);
    return reply({ ok: false, error: "Automatic review could not run; your request will follow normal approval." });
  }
});
