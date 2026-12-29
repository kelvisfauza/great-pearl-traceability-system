import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireStaff } from "../_shared/internal-auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { guaranteedDefaultLimitFactor, guarantorForBorrower, recoveryLimitFactor } from "../_shared/loan-easing.ts";
import { accountEvidence, employmentEvidence, enforceBusinessVerdict } from "../_shared/business-account-evidence.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const FEE = 10000;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const __caller = await requireStaff(req, corsHeaders);
  if (__caller instanceof Response) return __caller;

  try {
    const { employee_email: requestedEmail, requested_amount, requested_loan_type, requested_duration, guarantor_emails } = await req.json();
    // A borrower names guarantors only for the business loan, which is assessed against both of them; the
    // report then keeps who they are and whether they can stand, never their finances.
    const reviewer = __caller.isAdmin;
    if (!reviewer && requested_loan_type !== "business" && Array.isArray(guarantor_emails) && guarantor_emails.length) {
      return new Response(JSON.stringify({ ok:false,error:'Guarantor financial evaluation requires an authorized Finance review; your own eligibility remains available without guarantor details' }), { status:200,headers:{...corsHeaders,'Content-Type':'application/json'} });
    }
    // Staff may only evaluate their own loan; Admin/HR/Finance may evaluate anyone.
    const employee_email = __caller.isAdmin ? requestedEmail : __caller.email;
    if (!employee_email) {
      return new Response(JSON.stringify({ ok: false, error: "employee_email required" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Employee
    const { data: emp } = await supabase
      .from("employees")
      .select("id, name, email, salary, join_date, auth_user_id, created_at, wallet_account_number")
      .eq("email", employee_email)
      .single();
    if (!emp) {
      return new Response(JSON.stringify({ ok: false, error: "Employee not found" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const salary = Number(emp.salary || 0);
    const isBusinessLoan = requested_loan_type === "business";
    // Business loans are NOT salary-capped: the business is expected to
    // generate its own repayment capacity. The ceiling is driven by the
    // combined guarantor capacity (computed below), with a base floor and
    // an absolute product cap.
    // Admin-configurable product policy (Admin Settings → Loan Policy)
    let policy: any = {};
    try {
      const { data: polRow } = await supabase
        .from("system_settings")
        .select("setting_value")
        .eq("setting_key", "loan_product_limits")
        .maybeSingle();
      policy = (polRow as any)?.setting_value || {};
    } catch (_e) { policy = {}; }

    const BUSINESS_FLOOR = Number(policy.business_floor ?? 0);           // no courtesy lift — entitlement is real capacity only
    const BUSINESS_ABS_CAP = Number(policy.business_max ?? 15_000_000);  // absolute product ceiling (admin-set)
    const BUSINESS_SALARY_CAP = Number(policy.business_salary_cap ?? 6); // borrower salary multiple ceiling for business loans
    const HIGH_VALUE_THRESHOLD = Number(policy.high_value_threshold ?? 5_000_000);
    const HIGH_VALUE_COVERAGE = Number(policy.high_value_coverage ?? 1); // guarantor cover multiple required above threshold
    let maxLimit = isBusinessLoan ? BUSINESS_FLOOR : salary * 3;

    // Unified id
    const { data: unifiedId } = await supabase.rpc("get_unified_user_id", { input_email: employee_email });
    const userId = unifiedId || emp.auth_user_id;
    if (!userId) throw new Error("Wallet identity could not be verified. Please contact HR before evaluating.");

    // Read all evidence pages; an unreadable history is not a clean history.
    async function readAll(buildQuery: () => any) {
      const rows: any[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await buildQuery().range(offset, offset + 499);
        if (error) throw new Error("Account history could not be verified. Please retry the evaluation.");
        rows.push(...(data || []));
        if ((data || []).length < 500) return rows;
      }
    }

    // Loan history
    const loanHistory = await readAll(() => supabase
      .from("loans")
      .select("id, loan_amount, remaining_balance, status, duration_months, paid_amount, total_repayable, created_at, is_defaulted, guarantor_email, loan_type, missed_installments, penalty_amount")
      .eq("employee_email", employee_email)
      .order("created_at", { ascending: false }).order("id"));
    const loans = loanHistory || [];
    const completed = loans.filter((l: any) => l.status === "completed").length;
    // Only TRUE defaults count as hard denials. "overdue" is treated as a risk factor, not an auto-deny.
    const defaulted = loans.filter((l: any) => l.is_defaulted === true || l.status === "defaulted").length;
    const overdue = loans.filter((l: any) => l.status === "overdue").length;
    const active = loans.filter((l: any) => ["active", "pending_guarantor", "pending_admin"].includes(l.status));
    const outstanding = active.reduce((s: number, l: any) => s + Number(l.remaining_balance || l.loan_amount || 0), 0);
    const activePureSalary = active.filter((l: any) => l.loan_type === 'pure_salary').length;
    const totalMissedInstallments = loans.reduce((s: number, l: any) => s + Number(l.missed_installments || 0), 0);
    const totalPenaltyAmount = loans.reduce((s: number, l: any) => s + Number(l.penalty_amount || 0), 0);

    // Repayment quality from loan_repayments (on-time vs late)
    const loanIds = loans.map((l: any) => l.id);
    let repayOnTime = 0, repayLate = 0, repayOverdueOpen = 0, totalRepaymentPenalty = 0;
    if (loanIds.length) {
      const schedule = await readAll(() => supabase
        .from("loan_repayments")
        .select("status, due_date, paid_date, overdue_days, penalty_applied")
        .in("loan_id", loanIds).order("id"));
      for (const r of (schedule || []) as any[]) {
        totalRepaymentPenalty += Number(r.penalty_applied || 0);
        if (r.status === 'paid') {
          if (r.paid_date && r.due_date && new Date(r.paid_date) <= new Date(r.due_date)) repayOnTime++;
          else repayLate++;
        } else if (r.status === 'overdue' || (r.status === 'pending' && r.due_date && new Date(r.due_date) < new Date())) {
          repayOverdueOpen++;
        }
      }
    }
    const totalPaidInstallments = repayOnTime + repayLate;
    const onTimeRatio = totalPaidInstallments > 0 ? repayOnTime / totalPaidInstallments : 1;

    // Overdraft posture
    const { data: overdraft, error: overdraftError } = await supabase
      .from("overdraft_accounts")
      .select("status, outstanding_balance, approved_limit, frozen, first_negative_at, total_recovered, total_drawn")
      .eq("employee_email", employee_email)
      .maybeSingle();
    if (overdraftError) throw new Error("Overdraft history could not be verified. Please retry.");
    const overdraftActive = !!overdraft && overdraft.status === 'active';
    const overdraftOutstanding = Number(overdraft?.outstanding_balance || 0);
    const overdraftFrozen = !!overdraft?.frozen;
    const overdraftStaleDays = overdraft?.first_negative_at
      ? Math.floor((Date.now() - new Date(overdraft.first_negative_at).getTime()) / 86400000)
      : 0;

    // Salary advances (active / outstanding)
    const salAdv = await readAll(() => supabase
      .from("employee_salary_advances")
      .select("status, remaining_balance, original_amount")
      .eq("employee_email", employee_email).order("id"));
    const activeSalAdv = (salAdv || []).filter((s: any) => ['active','pending','approved'].includes(s.status));
    const salaryAdvanceOutstanding = activeSalAdv.reduce((s: number, a: any) => s + Number(a.remaining_balance || a.original_amount || 0), 0);

    // Guarantor defaults — instances where THIS user's loan caused their guarantor's wallet to be debited
    const guarantorDeducts = await readAll(() => supabase
      .from("ledger_entries")
      .select("amount, reference, metadata, created_at")
      .like("reference", "LOAN-GUARANTOR-%")
      .lt("amount", 0).order("id"));
    const myLoanIds = new Set(loans.map((l: any) => String(l.id)));
    const guarantorHits = (guarantorDeducts || []).filter((e: any) => {
      // reference format: LOAN-GUARANTOR-<loanId>-<n>
      const m = String(e.reference || "").match(/^LOAN-GUARANTOR-([0-9a-f-]+)-/i);
      return m && myLoanIds.has(m[1]);
    });
    const guarantorDefaultCount = new Set(guarantorHits.map((e: any) => String(e.reference).match(/^LOAN-GUARANTOR-([0-9a-f-]+)-/i)?.[1])).size;
    const guarantorDefaultAmount = guarantorHits.reduce((s: number, e: any) => s + Math.abs(Number(e.amount)), 0);

    // Times the borrower acted as GUARANTOR for others and was debited (signal of poor judgement / risky circle)
    const actedAsGuarantor = await readAll(() => supabase
      .from("ledger_entries")
      .select("amount, reference")
      .eq("user_id", userId)
      .like("reference", "LOAN-GUARANTOR-%")
      .lt("amount", 0).order("id"));
    const timesDebitedAsGuarantor = (actedAsGuarantor || []).length;

    // Full guarantor portfolio — every loan where THIS employee stood as guarantor.
    // We measure: total guaranteed, still-active exposure, completed cleanly,
    // and how many of THEIR guaranteed loans went bad or overdue.
    const guaranteedLoans = await readAll(() => supabase
      .from("loans")
      .select("id, loan_amount, remaining_balance, status, is_defaulted, employee_email")
      .eq("guarantor_email", employee_email).order("id"));
    const guarList = guaranteedLoans || [];
    const guaranteedActive = guarList.filter((l: any) => ["active", "pending_guarantor", "pending_admin"].includes(l.status));
    const guaranteedActiveCount = guaranteedActive.length;
    const guaranteedActiveExposure = guaranteedActive.reduce(
      (s: number, l: any) => s + Number(l.remaining_balance || l.loan_amount || 0), 0
    );
    const guaranteedCompleted = guarList.filter((l: any) => l.status === "completed").length;
    const guaranteedDefaulted = guarList.filter((l: any) => l.is_defaulted === true || l.status === "defaulted").length;
    const guaranteedOverdue = guarList.filter((l: any) => l.status === "overdue").length;
    const guaranteedTotalCount = guarList.length;

    // Loan frequency posture — repeat borrowers get progressively tighter caps.
    const totalLoansTaken = loans.length;
    const activeLoanCount = active.length;

    // Wallet snapshot — use server-side RPC to avoid the 1000-row PostgREST cap
    // that silently truncated the ledger sum for high-volume users.
    const { data: walletBalRaw, error: walletError } = await supabase.rpc("get_effective_wallet_balance", { p_user_id: userId });
    if (walletError || walletBalRaw === null || !Number.isFinite(Number(walletBalRaw))) {
      throw new Error("Wallet balance could not be verified. Please retry the evaluation.");
    }
    const walletBalance = Number(walletBalRaw ?? 0);

    // Repayment quality (last 6 months)
    const sixMo = new Date(); sixMo.setMonth(sixMo.getMonth() - 6);
    const repays = await readAll(() => supabase
      .from("ledger_entries")
      .select("amount, reference, created_at")
      .eq("user_id", userId)
      .like("reference", "LOAN-REPAY%")
      .gte("created_at", sixMo.toISOString()).order("created_at").order("id"));
    const repayCount = (repays || []).length;
    const repayTotal = (repays || []).reduce((s: number, e: any) => s + Math.abs(Number(e.amount)), 0);

    // Tenure
    const evaluatedAt = new Date();
    const tenureMonths = isBusinessLoan
      ? employmentEvidence(emp.join_date, evaluatedAt).tenure_months
      : emp.join_date ? Math.max(1, Math.round((Date.now() - new Date(emp.join_date).getTime()) / (30.44 * 86400000))) : 1;
    const walletTransactions = isBusinessLoan ? await readAll(() => supabase
      .from("ledger_entries").select("amount, source_category, reference, created_at")
      .eq("user_id", String(userId)).gte("created_at", sixMo.toISOString())
      .lte("created_at", evaluatedAt.toISOString()).order("created_at").order("id")) : [];
    const businessAccount = isBusinessLoan
      ? accountEvidence(walletTransactions, walletBalance, emp.join_date, evaluatedAt) : null;

    const requested = Number(requested_amount || 0);

    // ── GUARANTOR CAPACITY ────────────────────────────────────────────
    // Evaluate every proposed guarantor: can their salary + wallet + clean
    // record actually carry this amount? Their combined capacity caps the
    // borrower's limit (business loans especially, where 2 are required).
    const guarantorAssessments: any[] = [];
    let guarantorCapacityTotal = 0;
    let guarantorBlocked = false;
    const namedGuarantors = [...new Map((Array.isArray(guarantor_emails) ? guarantor_emails : [])
      .filter((e: unknown) => typeof e === "string" && e && e.toLowerCase() !== String(employee_email).toLowerCase())
      .map((e: string) => [e.toLowerCase(), e])).values()].slice(0, 2);
    for (const gEmail of namedGuarantors) {
      const { data: gEmp } = await supabase
        .from("employees")
        .select("name, email, salary, join_date, auth_user_id")
        .eq("email", gEmail)
        .maybeSingle();
      if (!gEmp) continue;
      const gSalary = Number(gEmp.salary || 0);
      const { data: gUid } = await supabase.rpc("get_unified_user_id", { input_email: gEmail });
      const gUserId = gUid || gEmp.auth_user_id;
      let gWallet = 0;
      if (gUserId) {
        const { data: gBal, error: gBalanceError } = await supabase.rpc("get_effective_wallet_balance", { p_user_id: gUserId });
        if (gBalanceError || gBal === null) throw new Error("Guarantor wallet could not be verified. Please retry.");
        gWallet = Number(gBal);
      }
      const gGuaranteed = await readAll(() => supabase
        .from("loans")
        .select("id, loan_amount, remaining_balance, status, is_defaulted")
        .eq("guarantor_email", gEmail).order("id"));
      const gList = gGuaranteed || [];
      const gActive = gList.filter((l: any) => ["active", "pending_guarantor", "pending_admin"].includes(l.status));
      const gExposure = gActive.reduce((s: number, l: any) => s + Number(l.remaining_balance || l.loan_amount || 0), 0);
      const gBadGuarantees = gList.filter((l: any) => l.is_defaulted === true || l.status === "defaulted").length;
      const gOwn = await readAll(() => supabase
        .from("loans")
        .select("id, remaining_balance, loan_amount, status, is_defaulted")
        .eq("employee_email", gEmail).order("id"));
      const gOwnList = gOwn || [];
      const gOwnDefaults = gOwnList.filter((l: any) => l.is_defaulted === true || l.status === "defaulted").length;
      const gOwnOverdue = gOwnList.filter((l: any) => l.status === "overdue").length;
      const gOwnOutstanding = gOwnList
        .filter((l: any) => l.status === "active")
        .reduce((s: number, l: any) => s + Number(l.remaining_balance || 0), 0);

      // Has this guarantor ever been debited because someone they backed failed?
      let gRecoveryHits = 0;
      if (gUserId) {
        const gRec = await readAll(() => supabase
          .from("ledger_entries")
          .select("id")
          .eq("user_id", String(gUserId))
          .like("reference", "LOAN-GUARANTOR-%").order("id"));
        gRecoveryHits = (gRec || []).length;
      }

      // Capacity = N× salary + half of positive wallet, minus their own debt
      // and half of what they already guarantee. Business loans lean harder on
      // guarantors (4× salary) since there is no borrower salary cap.
      const gMultiple = isBusinessLoan ? 4 : 2;
      let capacity = Math.round(gSalary * gMultiple + Math.max(0, gWallet) * 0.5 - gOwnOutstanding * 0.5 - gExposure * 0.5);
      const notes: string[] = [];
      // A guarantor sitting in overdraft (negative wallet) carries that debt fully.
      if (gWallet < 0) {
        capacity = Math.round(capacity + gWallet); // gWallet is negative
        notes.push(`wallet in overdraft UGX ${Math.abs(Math.round(gWallet)).toLocaleString()}`);
      }
      if (gSalary <= 0) { capacity = 0; notes.push("no salary on record"); }
      if (gOwnDefaults > 0) { capacity = 0; notes.push(`${gOwnDefaults} own default(s)`); }
      if (gBadGuarantees > 0) { capacity = 0; notes.push(`${gBadGuarantees} guaranteed loan(s) defaulted`); }
      if (gOwnOverdue > 0) { capacity = 0; notes.push(`${gOwnOverdue} own loan(s) currently overdue`); }
      if (gRecoveryHits > 0) {
        capacity = Math.round(capacity * 0.5);
        notes.push(`previously debited ${gRecoveryHits}× as guarantor`);
      }
      if (gExposure > 0) notes.push(`already guaranteeing UGX ${gExposure.toLocaleString()}`);
      capacity = Math.max(0, capacity);
      if (capacity <= 0) guarantorBlocked = true;
      guarantorCapacityTotal += capacity;
      guarantorAssessments.push({
        email: gEmail, name: gEmp.name, salary: gSalary, wallet_balance: Math.round(gWallet),
        active_guarantee_exposure: gExposure, guaranteed_defaults: gBadGuarantees,
        own_defaults: gOwnDefaults, own_overdue: gOwnOverdue, own_outstanding: gOwnOutstanding,
        guarantor_recovery_hits: gRecoveryHits, capacity, notes,
      });
    }

    // Total existing debt obligations (loans + salary advance + overdraft drawn)
    const totalDebtObligations = outstanding + salaryAdvanceOutstanding + overdraftOutstanding;
    const debtToSalaryRatio = salary > 0 ? totalDebtObligations / salary : 999;

    // ── BUSINESS LOAN ELIGIBILITY GATES ───────────────────────────────
    // The 8% business product is reserved for proven borrowers so it does
    // not undercut the other loan products for everyone.
    let businessDenyReason: string | null = null;
    if (isBusinessLoan) {
      if (businessAccount?.blocking_reasons.length) businessDenyReason = businessAccount.blocking_reasons.join("; ");
      else if (tenureMonths < 6) businessDenyReason = `Tenure ${tenureMonths} month(s) — business loans require at least 6 months of employment`;
      else if (completed < 1) businessDenyReason = "No completed loan on record — must successfully finish a smaller loan first";
      else if (defaulted > 0) businessDenyReason = "Prior default on record";
      else if (debtToSalaryRatio >= 2) businessDenyReason = `Debt-to-salary ratio ${debtToSalaryRatio.toFixed(2)}× — too leveraged for a business facility`;
    }

    // Guarantor capacity drives the entitlement for guarantor-backed products.
    if (isBusinessLoan) {
      if (guarantorAssessments.length > 0) {
        // The floor is a courtesy for CLEAN guarantors only — it must never lift
        // a weak/bad-debt guarantor pair up to 2M. Anything below the floor is
        // honoured at the true combined capacity.
        const allClean = guarantorAssessments.every((g: any) =>
          g.capacity > 0 && g.own_defaults === 0 && g.guaranteed_defaults === 0 &&
          (g.own_overdue || 0) === 0 && (g.guarantor_recovery_hits || 0) === 0 && g.wallet_balance >= 0
        );
        maxLimit = Math.min(
          BUSINESS_ABS_CAP,
          allClean ? Math.max(BUSINESS_FLOOR, guarantorCapacityTotal) : guarantorCapacityTotal,
        );
        // Security & recovery policy for high-value facilities: above the
        // high-value threshold the guarantors must fully cover the facility
        // (coverage multiple) AND be completely clean. Otherwise the offer is
        // trimmed back to the threshold / actual covered amount.
        if (maxLimit > HIGH_VALUE_THRESHOLD) {
          const covered = HIGH_VALUE_COVERAGE > 0
            ? Math.floor(guarantorCapacityTotal / HIGH_VALUE_COVERAGE)
            : guarantorCapacityTotal;
          if (!allClean) {
            maxLimit = Math.min(maxLimit, HIGH_VALUE_THRESHOLD);
          } else {
            maxLimit = Math.min(maxLimit, Math.max(HIGH_VALUE_THRESHOLD, covered));
          }
        }
      }
      // Business loans are also capped by the borrower's own salary so the
      // cheapest product cannot dwarf what their paycheck can service.
      if (salary > 0) maxLimit = Math.min(maxLimit, salary * BUSINESS_SALARY_CAP);
      if (guarantorBlocked) maxLimit = 0;
      if (businessDenyReason) maxLimit = 0;
    } else if (guarantorAssessments.length > 0) {
      maxLimit = Math.max(0, Math.min(maxLimit, guarantorCapacityTotal));
    }

    // Heuristic fallback — start from FULL entitlement (3× salary), not requested.
    // The "limit" shown to user must reflect what they're entitled to, not what they typed.
    const hasActive = active.length > 0;
    let fallbackDecision: "approve" | "top_up" | "deny" = "approve";
    let fallbackAmount = maxLimit; // Start at full 3× salary entitlement
    const fallbackFactors: string[] = [];

    if (defaulted > 0) {
      fallbackDecision = "deny";
      fallbackAmount = 0;
      fallbackFactors.push(`${defaulted} prior default(s)`);
    } else if (businessDenyReason) {
      fallbackDecision = "deny";
      fallbackAmount = 0;
      fallbackFactors.push(businessDenyReason);
    } else if (salary <= 0 && !isBusinessLoan) {
      fallbackDecision = "deny";
      fallbackAmount = 0;
      fallbackFactors.push("No salary on record");
    } else if (overdraftFrozen) {
      fallbackDecision = "deny";
      fallbackAmount = 0;
      fallbackFactors.push("Overdraft account is frozen");
    } else if (overdraftActive && overdraftStaleDays > 45 && overdraftOutstanding > 0) {
      fallbackDecision = "deny";
      fallbackAmount = 0;
      fallbackFactors.push(`Overdraft negative for ${overdraftStaleDays} days unrecovered`);
    } else if (repayOverdueOpen >= 2) {
      fallbackDecision = "deny";
      fallbackAmount = 0;
      fallbackFactors.push(`${repayOverdueOpen} overdue installments on existing loan(s)`);
    } else if (activeLoanCount >= 2) {
      // Hard rule: no third loan while two are still open.
      fallbackDecision = "deny";
      fallbackAmount = 0;
      fallbackFactors.push(`${activeLoanCount} loans already active/pending – finish one first`);
    } else if (debtToSalaryRatio >= 3 && !isBusinessLoan) {
      fallbackDecision = "deny";
      fallbackAmount = 0;
      fallbackFactors.push(`Debt load already ${debtToSalaryRatio.toFixed(1)}× salary`);
    } else if (tenureMonths < 2 && !isBusinessLoan) {
      fallbackAmount = Math.min(fallbackAmount, Math.round(salary * 1.5));
      fallbackFactors.push("New employee (< 2 months) – limit capped at 1.5× salary");
    }

    // Penalty / late-payment posture
    if (onTimeRatio < 0.5 && totalPaidInstallments >= 2) {
      fallbackAmount = Math.round(fallbackAmount * 0.4);
      fallbackFactors.push(`Poor repayment timeliness: only ${Math.round(onTimeRatio*100)}% on-time`);
    } else if (onTimeRatio < 0.8 && totalPaidInstallments >= 2) {
      fallbackAmount = Math.round(fallbackAmount * 0.7);
      fallbackFactors.push(`Mixed repayment timeliness: ${Math.round(onTimeRatio*100)}% on-time`);
    }
    if (totalMissedInstallments >= 3) {
      fallbackAmount = Math.round(fallbackAmount * 0.5);
      fallbackFactors.push(`${totalMissedInstallments} missed installments historically`);
    }
    if (totalPenaltyAmount + totalRepaymentPenalty > 0) {
      fallbackAmount = Math.round(fallbackAmount * 0.8);
      fallbackFactors.push(`Penalties accrued: UGX ${(totalPenaltyAmount + totalRepaymentPenalty).toLocaleString()}`);
    }
    if (timesDebitedAsGuarantor > 0) {
      fallbackAmount = Math.round(fallbackAmount * 0.85);
      fallbackFactors.push(`Debited ${timesDebitedAsGuarantor}× as guarantor for others`);
    }

    // Guarantor-behaviour reductions (borrower's own conduct as guarantor for others).
    // With risk cover charged, a weak guarantor record cuts the offer instead of refusing it.
    let eased = false;
    if (guaranteedDefaulted >= 1) {
      const keep = guaranteedDefaultLimitFactor(guaranteedDefaulted);
      fallbackAmount = Math.round(fallbackAmount * keep);
      fallbackFactors.push(`${guaranteedDefaulted} guaranteed loan(s) defaulted – limit reduced ${Math.round((1 - keep) * 100)}%`);
      if (guaranteedDefaulted >= 2) eased = true;
    }
    if (guaranteedOverdue > 0) {
      fallbackAmount = Math.round(fallbackAmount * 0.75);
      fallbackFactors.push(`${guaranteedOverdue} guaranteed loan(s) currently overdue – limit reduced 25%`);
    }
    if (guaranteedActiveCount >= 3) {
      fallbackAmount = Math.round(fallbackAmount * 0.6);
      fallbackFactors.push(`Guaranteeing ${guaranteedActiveCount} active loans (UGX ${guaranteedActiveExposure.toLocaleString()} exposure) – limit reduced 40%`);
    } else if (guaranteedActiveCount === 2) {
      fallbackAmount = Math.round(fallbackAmount * 0.8);
      fallbackFactors.push(`Guaranteeing 2 active loans – limit reduced 20%`);
    }
    // Subtract guarantor exposure from headroom (this money is already at risk on their neck)
    if (guaranteedActiveExposure > 0) {
      const exposureShare = Math.round(guaranteedActiveExposure * 0.5);
      fallbackAmount = Math.max(0, fallbackAmount - exposureShare);
      fallbackFactors.push(`50% of guarantor exposure (UGX ${exposureShare.toLocaleString()}) reserved`);
    }
    if (guaranteedCompleted >= 2 && guaranteedDefaulted === 0 && guaranteedOverdue === 0) {
      // Reward a clean guarantor record — small boost within cap.
      fallbackAmount = Math.min(maxLimit, Math.round(fallbackAmount * 1.05));
      fallbackFactors.push(`Clean guarantor record: ${guaranteedCompleted} loans backed & completed`);
    }

    // Frequent-borrower reductions — cumulative loan history.
    if (totalLoansTaken >= 7) {
      fallbackAmount = Math.round(fallbackAmount * 0.55);
      fallbackFactors.push(`Heavy borrower: ${totalLoansTaken} loans on file – limit reduced 45%`);
    } else if (totalLoansTaken >= 5) {
      fallbackAmount = Math.round(fallbackAmount * 0.7);
      fallbackFactors.push(`Frequent borrower: ${totalLoansTaken} loans on file – limit reduced 30%`);
    } else if (totalLoansTaken >= 3) {
      fallbackAmount = Math.round(fallbackAmount * 0.85);
      fallbackFactors.push(`Repeat borrower: ${totalLoansTaken} loans on file – limit reduced 15%`);
    }

    if (overdraftActive && overdraftOutstanding > 0) {
      fallbackFactors.push(`Active overdraft draw: UGX ${overdraftOutstanding.toLocaleString()}`);
      fallbackAmount = Math.max(0, fallbackAmount - overdraftOutstanding);
    }
    if (salaryAdvanceOutstanding > 0) {
      fallbackFactors.push(`Outstanding salary advance: UGX ${salaryAdvanceOutstanding.toLocaleString()}`);
      fallbackAmount = Math.max(0, fallbackAmount - salaryAdvanceOutstanding);
    }
    if (activePureSalary > 0) {
      fallbackDecision = fallbackDecision === 'deny' ? 'deny' : 'top_up';
      fallbackFactors.push("Active pure-salary loan in force");
    }

    if (overdue > 0) {
      fallbackAmount = Math.round(fallbackAmount * 0.6);
      fallbackFactors.push(`${overdue} overdue loan(s) – limit reduced by 40%`);
    }
    if (guarantorDefaultCount > 0) {
      // Never a refusal by itself: the loan carries risk cover, so the offer is cut instead.
      const keep = recoveryLimitFactor(guarantorDefaultCount);
      fallbackAmount = Math.round(fallbackAmount * keep);
      fallbackFactors.push(`${guarantorDefaultCount} loan(s) recovered from a guarantor (UGX ${guarantorDefaultAmount.toLocaleString()}) – limit reduced by ${Math.round((1 - keep) * 100)}%`);
      if (guarantorDefaultCount >= 2) eased = true;
    }
    // What an eased borrower may be offered at most, whatever the later steps add back.
    const easedCap = eased ? fallbackAmount : null;
    if (hasActive && fallbackDecision !== "deny") {
      fallbackDecision = "top_up";
      fallbackAmount = Math.max(0, (isBusinessLoan ? fallbackAmount : maxLimit) - outstanding);
      fallbackFactors.push(`Existing active loan – top-up only (outstanding: UGX ${outstanding.toLocaleString()})`);
    }
    // Reward clean repayment history with full entitlement
    if (!isBusinessLoan && completed >= 1 && defaulted === 0 && guarantorDefaultCount === 0 && fallbackDecision === "approve") {
      fallbackAmount = maxLimit;
      fallbackFactors.push(
        isBusinessLoan
          ? `Clean history – full guarantor-backed business entitlement (UGX ${maxLimit.toLocaleString()})`
          : `Clean history – full 3× salary entitlement (UGX ${maxLimit.toLocaleString()})`,
      );
    }
    if (easedCap !== null && fallbackDecision !== "deny") {
      fallbackAmount = Math.max(0, Math.min(fallbackAmount, easedCap));
      // The reduced offer is also the most that can be asked for, not the full salary multiple.
      if (!isBusinessLoan) maxLimit = Math.min(maxLimit, fallbackAmount);
      if (fallbackAmount <= 0) {
        fallbackDecision = "deny";
        fallbackFactors.push("What is already owed uses up the reduced limit");
      }
    }
    if (completed >= 2) fallbackFactors.push(`Strong repayment history: ${completed} loans completed`);
    if (repayCount >= 4) fallbackFactors.push(`Consistent repayments: ${repayCount} payments in last 6 months`);

    // Guarantor-capacity effects
    if (guarantorAssessments.length > 0) {
      for (const g of guarantorAssessments) {
        fallbackFactors.push(reviewer
          ? `Guarantor ${g.name}: capacity UGX ${g.capacity.toLocaleString()}${g.notes.length ? ` (${g.notes.join('; ')})` : ''}`
          : `Guarantor ${g.name}: ${g.capacity > 0 ? "can stand for this loan" : "cannot stand for this loan now"}`);
      }
      fallbackAmount = Math.min(fallbackAmount, guarantorCapacityTotal);
    }
    if (isBusinessLoan) {
      if (guarantorAssessments.length < 2) {
        fallbackDecision = "deny";
        fallbackAmount = 0;
        fallbackFactors.push("Employee Business Loan requires 2 qualifying guarantors");
      } else if (guarantorBlocked) {
        fallbackDecision = "deny";
        fallbackAmount = 0;
        fallbackFactors.push("One of the guarantors cannot carry this loan (no capacity or bad record)");
      }
      // The saved enforceable ceiling must retain all deterministic reductions.
      maxLimit = Math.max(0, Math.min(maxLimit, fallbackAmount));
      fallbackFactors.push(...(businessAccount?.blocking_reasons || []));
    }

    let decision = fallbackDecision;
    let recommendedAmount = fallbackAmount;
    let recommendedType = requested_loan_type || (recommendedAmount > salary ? "long_term" : "quick");
    let recommendedDuration = Number(requested_duration) || (recommendedAmount > salary ? 3 : 1);
    const riskScore = Math.max(
      5,
      80
        - defaulted * 30
        - guarantorDefaultCount * 35
        - repayOverdueOpen * 15
        - totalMissedInstallments * 5
        - (overdraftActive && overdraftOutstanding > 0 ? 10 : 0)
        - (salaryAdvanceOutstanding > 0 ? 5 : 0)
        - Math.round((1 - onTimeRatio) * 20)
        - guaranteedDefaulted * 25
        - guaranteedOverdue * 10
        - Math.max(0, guaranteedActiveCount - 1) * 5
        - Math.max(0, totalLoansTaken - 2) * 3
        + completed * 5
        + (guaranteedCompleted >= 2 && guaranteedDefaulted === 0 ? 5 : 0)
        - (hasActive ? 10 : 0)
    );
    let factors = fallbackFactors.length ? fallbackFactors : ["Standard evaluation applied"];

    if (LOVABLE_API_KEY) {
      const prompt = `You are a strict loan underwriter for an employee loan system. Decide based on the data below.

EMPLOYEE
- Name: ${emp.name}
- Monthly Salary (UGX): ${salary}
- Tenure (months): ${tenureMonths}
- Wallet balance (UGX): ${walletBalance.toFixed(0)}
${businessAccount ? `- Joining date (verified employee record): ${businessAccount.join_date || "UNVERIFIED"}
- Wallet evidence over the last 6 months: ${JSON.stringify(businessAccount)}
- Loan disbursements and internal transfers are NOT proof of business income. Do not infer business turnover from wallet credits.
- Deterministic decision: ${fallbackDecision}; this cannot be relaxed by AI.` : ""}

LOAN HISTORY
- Completed loans: ${completed}
- Defaulted/Overdue: ${defaulted}
- Active/Pending: ${active.length}
- Total outstanding (UGX): ${outstanding}
- Repayments last 6 months: ${repayCount} totaling UGX ${repayTotal}
- On-time repayment ratio: ${(onTimeRatio * 100).toFixed(0)}% (${repayOnTime} on-time, ${repayLate} late, ${repayOverdueOpen} currently overdue)
- Missed installments (lifetime): ${totalMissedInstallments}
- Penalties accrued (lifetime UGX): ${totalPenaltyAmount + totalRepaymentPenalty}
- Loans recovered from GUARANTOR (borrower failed, guarantor wallet debited): ${guarantorDefaultCount} occurrence(s), total UGX ${guarantorDefaultAmount}
- Times debited as guarantor for others: ${timesDebitedAsGuarantor}

GUARANTOR BEHAVIOUR (this borrower acting AS guarantor for others)
- Total loans guaranteed for others: ${guaranteedTotalCount}
- Currently active as guarantor: ${guaranteedActiveCount} loans, exposure UGX ${guaranteedActiveExposure}
- Guaranteed loans completed cleanly: ${guaranteedCompleted}
- Guaranteed loans defaulted: ${guaranteedDefaulted}
- Guaranteed loans currently overdue: ${guaranteedOverdue}

BORROWER FREQUENCY
- Total loans ever taken: ${totalLoansTaken}
- Currently active/pending loans: ${activeLoanCount}

OTHER DEBT
- Overdraft: ${overdraftActive ? `ACTIVE, outstanding UGX ${overdraftOutstanding}, frozen=${overdraftFrozen}, days-negative=${overdraftStaleDays}` : 'none'}
- Salary advance outstanding (UGX): ${salaryAdvanceOutstanding}
- Active pure-salary loans: ${activePureSalary}
- Total debt obligations (UGX): ${totalDebtObligations} (debt-to-salary ${debtToSalaryRatio.toFixed(2)}×)

REQUEST
- Requested amount (UGX): ${requested}
- Requested type: ${requested_loan_type || "unspecified"}
- Requested duration (months): ${requested_duration || "unspecified"}

PROPOSED GUARANTORS (their own capacity to carry this loan)
${!reviewer && guarantorAssessments.length
  ? `- ${guarantorAssessments.length} proposed; ${guarantorBlocked ? "at least one cannot stand for this loan" : "each can stand for this loan"}. Their individual finances are withheld from this report: do not state or guess them.`
  : guarantorAssessments.length
  ? guarantorAssessments.map((g: any) => `- ${g.name} (${g.email}): salary UGX ${g.salary}, wallet UGX ${g.wallet_balance}, already guaranteeing UGX ${g.active_guarantee_exposure}, own outstanding UGX ${g.own_outstanding}, own defaults ${g.own_defaults}, own overdue loans ${g.own_overdue}, guaranteed defaults ${g.guaranteed_defaults}, times debited as guarantor ${g.guarantor_recovery_hits} → assessed capacity UGX ${g.capacity}${g.notes?.length ? ` [${g.notes.join('; ')}]` : ''}`).join("\n")
  : "- none supplied"}
- Combined guarantor capacity (UGX): ${guarantorCapacityTotal}
${isBusinessLoan ? `- This is an EMPLOYEE BUSINESS LOAN: 8%/month flat (total interest capped at 30%), up to 8 months, requires 2 guarantors whose wallets can be debited. It is a PRIVILEGED product, not a general cheap loan. Eligibility gates (already enforced — if a gate failed the limit is 0 and you MUST deny): at least 6 months tenure, at least 1 successfully completed loan, no defaults, debt-to-salary below 2×. The ceiling is the LOWER of combined guarantor capacity (UGX ${guarantorCapacityTotal}), 6× the borrower's salary, and UGX 15,000,000 → effective limit UGX ${maxLimit}. There is no courtesy floor — weak guarantors mean a small or zero limit. DO reduce the offer for salary size, short tenure, high debt-to-salary ratio, thin repayment history, or any sign the "business" is really consumption. Deny if fewer than 2 guarantors qualify or any guarantor capacity is 0.` : ""}

RULES (be fair — approve when reasonable; only deny on clear red flags)
- IMPORTANT: recommended_amount = the user's ENTITLEMENT/LIMIT, NOT the requested amount.
  Always award the maximum the borrower qualifies for, ignoring what they typed in "Requested".
- Hard cap: recommended_amount must NEVER exceed UGX ${maxLimit} (${isBusinessLoan ? "guarantor-backed business ceiling" : "3× salary"}).
- Default for clean borrowers = the full ${maxLimit}. Do not award less unless a rule below reduces it.
- Subtract outstanding from any new approval.
- "deny" if ANY of: 1+ true defaults; overdraft frozen; overdraft negative >45 days; 2+ currently-overdue installments; on-time repayment ratio < 30% with ≥3 paid installments${isBusinessLoan ? "" : "; salary is 0; debt-to-salary ratio ≥ 3×"}.
- "deny" if 2+ active/pending loans already open (must finish one first).
- Every loan carries risk cover insurance (5-10% of the amount for riskier scores), so prefer a SMALLER OFFER over a refusal. Deny ONLY for the reasons listed above.
- 2+ loans they GUARANTEED for others defaulted → reduce ~60%, do NOT deny.
- 1 guarantor recovery = reduce limit ~50% but still approve/top_up. 2+ guarantor recoveries = reduce ~70%, do NOT deny.
- 1 guaranteed loan defaulted → reduce ~40%. Any guaranteed loan currently overdue → reduce ~25%.
- Guaranteeing 2 active loans → reduce 20%; 3+ active guarantees → reduce 40%.
- Reserve 50% of the borrower's active guarantor exposure from their headroom (it's already at risk on their neck).
- Clean guarantor record (2+ guaranteed loans completed, none bad) → small +5% bonus within the cap.
- Frequent borrower penalty: 3-4 lifetime loans → reduce 15%; 5-6 → reduce 30%; 7+ → reduce 45%.
- Overdue loans (not yet defaulted) = reduce limit ~40%, do NOT deny.
- Subtract active overdraft outstanding AND outstanding salary advances from any new approval (they share the same paycheck).
- On-time ratio 30-80% with ≥2 paid → reduce 30-60%.
- Lifetime missed installments ≥ 3 → reduce 50%.
- Any historical penalty (loans.penalty_amount or loan_repayments.penalty_applied > 0) → reduce 20%.
- Times debited as guarantor for others ≥ 1 → reduce 15% (signals risky circle).
- Active pure-salary loan → force "top_up" never "approve" (salary already pledged).
- Clean history with completed loans = ALWAYS award the full ${maxLimit} cap.
- Active loan + clean repayments → "top_up" (cap minus outstanding).
- New employee (<2 months) → cap at 1.5× salary.
- No history but tenure ≥ 2 months → award 2× to 3× salary (lean generous).
- Choose recommended_loan_type: "quick" (≤1 month, weekly) or "long_term" (>1 month). For a business-loan request keep the amount within combined guarantor capacity.
- NEVER recommend more than the combined guarantor capacity when guarantors are listed above.

Return only JSON via the tool call.`;

      try {
        const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "google/gemini-3-flash-preview",
            messages: [
              { role: "system", content: "You are a credit underwriter. Always call the provided tool." },
              { role: "user", content: prompt },
            ],
            tools: [{
              type: "function",
              function: {
                name: "submit_evaluation",
                description: "Submit the loan underwriting verdict",
                parameters: {
                  type: "object",
                  properties: {
                    decision: { type: "string", enum: ["approve", "top_up", "deny"] },
                    recommended_amount: { type: "number" },
                    recommended_loan_type: { type: "string", enum: ["quick", "long_term"] },
                    recommended_duration_months: { type: "integer", minimum: 1, maximum: 8 },
                    factors: { type: "array", items: { type: "string" }, maxItems: 5 },
                    summary: { type: "string" },
                  },
                  required: ["decision", "recommended_amount", "recommended_loan_type", "recommended_duration_months", "factors", "summary"],
                  additionalProperties: false,
                },
              },
            }],
            tool_choice: { type: "function", function: { name: "submit_evaluation" } },
          }),
        });

        if (aiResp.ok) {
          const aj = await aiResp.json();
          const tc = aj.choices?.[0]?.message?.tool_calls?.[0];
          if (tc?.function?.arguments) {
            const args = JSON.parse(tc.function.arguments);
            decision = args.decision;
            recommendedAmount = Math.min(Number(args.recommended_amount || 0), maxLimit);
            recommendedType = args.recommended_loan_type;
            recommendedDuration = args.recommended_duration_months;
            // The score stays the system's own (higher = safer): it sets the risk cover fee, so the
            // written analysis may explain the decision but never replace the score.
            factors = [args.summary, ...(args.factors || [])].filter(Boolean).slice(0, 6);
            // The system's own rules decide a refusal; the written analysis cannot refuse an offer they allow.
            if (fallbackDecision !== "deny" && (decision === "deny" || !(recommendedAmount > 0))) {
              if (decision === "deny") { decision = fallbackDecision; factors = fallbackFactors.length ? fallbackFactors : ["Standard evaluation applied"]; }
              recommendedAmount = fallbackAmount;
            }
          }
        } else {
          console.error("AI gateway error", aiResp.status, await aiResp.text());
        }
      } catch (e) {
        console.error("AI call failed:", e);
      }
    }

    // Enforce hard cap
    recommendedAmount = Math.min(recommendedAmount, maxLimit);
    if (decision === "deny") recommendedAmount = 0;
    if (isBusinessLoan) {
      recommendedType = "business";
      recommendedDuration = Math.min(8, Math.max(1, Number(recommendedDuration) || Number(requested_duration) || 3));
      if (guarantorAssessments.length < 2 || guarantorBlocked || businessDenyReason) {
        decision = "deny";
        recommendedAmount = 0;
        if (businessDenyReason) factors = [businessDenyReason, ...factors].filter(Boolean).slice(0, 6);
      }
      recommendedAmount = Math.min(recommendedAmount, guarantorCapacityTotal);
      const enforced = enforceBusinessVerdict(decision, recommendedAmount, maxLimit,
        fallbackDecision === "deny" ? fallbackFactors : businessAccount?.blocking_reasons || []);
      decision = enforced.decision as typeof decision;
      recommendedAmount = enforced.amount;
      maxLimit = enforced.limit;
      factors = [...new Set([...fallbackFactors, ...factors])];
    }

    // Persist report
    const { data: rep, error: repErr } = await supabase
      .from("loan_evaluations")
      .insert({
        employee_email,
        employee_name: emp.name,
        salary,
        max_limit: maxLimit,
        recommended_amount: recommendedAmount,
        recommended_loan_type: recommendedType,
        recommended_duration_months: recommendedDuration,
        decision,
        risk_score: riskScore,
        factors,
        history_summary: {
          completed_loans: completed,
          defaulted_loans: defaulted,
          active_loans: active.length,
          outstanding,
          tenure_months: tenureMonths,
          ...(businessAccount ? {
            employment_join_date: businessAccount.join_date,
            employee_record_created_at: emp.created_at,
            wallet_account_number: emp.wallet_account_number,
            account_transactions_6mo: businessAccount,
          } : {}),
          wallet_balance: walletBalance,
          repayments_6mo_count: repayCount,
          repayments_6mo_total: repayTotal,
          guarantor_default_count: guarantorDefaultCount,
          guarantor_default_amount: guarantorDefaultAmount,
          on_time_ratio: Number(onTimeRatio.toFixed(2)),
          repay_on_time: repayOnTime,
          repay_late: repayLate,
          repay_overdue_open: repayOverdueOpen,
          missed_installments_total: totalMissedInstallments,
          penalty_amount_total: totalPenaltyAmount + totalRepaymentPenalty,
          overdraft_active: overdraftActive,
          overdraft_outstanding: overdraftOutstanding,
          overdraft_frozen: overdraftFrozen,
          overdraft_stale_days: overdraftStaleDays,
          salary_advance_outstanding: salaryAdvanceOutstanding,
          active_pure_salary_loans: activePureSalary,
          times_debited_as_guarantor: timesDebitedAsGuarantor,
          guaranteed_total_count: guaranteedTotalCount,
          guaranteed_active_count: guaranteedActiveCount,
          guaranteed_active_exposure: guaranteedActiveExposure,
          guaranteed_completed: guaranteedCompleted,
          guaranteed_defaulted: guaranteedDefaulted,
          guaranteed_overdue: guaranteedOverdue,
          total_loans_taken: totalLoansTaken,
          debt_to_salary_ratio: Number(debtToSalaryRatio.toFixed(2)),
          guarantor_assessments: reviewer ? guarantorAssessments : guarantorAssessments.map(guarantorForBorrower),
          ...(reviewer || !guarantorAssessments.length ? {} : { guarantor_details_withheld: true }),
          guarantor_capacity_total: guarantorCapacityTotal,
        },
        fee_amount: FEE,
      })
      .select()
      .single();

    if (repErr) {
      return new Response(JSON.stringify({ ok: false, error: repErr.message }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true, report: rep }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("loan-evaluation error:", e);
    return new Response(JSON.stringify({ ok: false, error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});