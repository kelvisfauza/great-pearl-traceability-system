// Records a loan repayment atomically (service role):
//   1. Inserts the LOAN_REPAYMENT ledger debit. A wallet repayment bigger than
//      the wallet uses overdraft only when the borrower agreed, has an active
//      unfrozen overdraft with room, and pays the 2.75% access fee; the shortfall
//      and fee are worked out in the database, never taken from the caller.
//   2. Updates the loan: paid_amount, remaining_balance, status.
//   3. Marks unpaid installments as paid (earliest first).
//
// Only for wallet / cash / bank_deposit methods. Mobile money is handled
// by the gosentepay-callback flow (paired DEPOSIT + LOAN_REPAYMENT on
// Yo SUCCESS). Called from QuickLoans.tsx (early payoff + wallet repay).
import { requireStaff } from "../_shared/internal-auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const __caller = await requireStaff(req, corsHeaders);
  if (__caller instanceof Response) return __caller;

  try {
    const body = await req.json();
    const { loan_id, amount, method, notes, uses_overdraft } = body || {};

    if (!loan_id || !amount || amount <= 0 || !method) {
      return new Response(JSON.stringify({ ok: false, error: "loan_id, amount, method required" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    if (method === "mobile_money") {
      return new Response(JSON.stringify({ ok: false, error: "Mobile money repayments are handled by the MoMo callback flow, not this function." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const allowedMethods = ["wallet", "cash", "bank_deposit"];
    if (!allowedMethods.includes(method)) {
      return new Response(JSON.stringify({ ok: false, error: `Unsupported method: ${method}` }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    // Cash and bank-deposit repayments must be confirmed by Finance/Admin staff;
    // borrowers may only repay from their own wallet balance.
    if (method !== "wallet" && !__caller.isAdmin) {
      return new Response(JSON.stringify({ ok: false, error: "Only Finance can record cash or bank deposit repayments." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200,
      });
    }

    // 1) Load loan
    const { data: loan, error: loanErr } = await supabase
      .from("loans")
      .select("*")
      .eq("id", loan_id)
      .single();
    if (loanErr || !loan) throw new Error("Loan not found");
    if (!__caller.isAdmin && String(loan.employee_email || "").toLowerCase() !== __caller.email) {
      return new Response(JSON.stringify({ ok: false, error: "You can only repay your own loan." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200,
      });
    }
    if (loan.status !== "active") {
      return new Response(JSON.stringify({ ok: false, error: `Loan is not active (status: ${loan.status})` }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    // 1b) What closes this loan today is worked out in the database, never taken from the caller:
    //     principal still owed + daily interest for the days held + penalties, capped at the scheduled
    //     balance. A payment above it is refused, and only a payment that reaches it closes the loan.
    const { data: payoffRaw, error: payoffErr } = await supabase.rpc("loan_early_payoff_by_id", { p_loan_id: loan_id });
    const payoff = Number(payoffRaw);
    if (payoffErr || payoffRaw === null || !Number.isFinite(payoff)) throw new Error("Could not work out what is owed on this loan");
    if (payoff <= 0) {
      return new Response(JSON.stringify({ ok: false, error: "Nothing is owed on this loan." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200,
      });
    }
    if (Number(amount) > payoff) {
      return new Response(JSON.stringify({ ok: false, error: `The most that can be paid on this loan now is UGX ${payoff.toLocaleString()}.`, payoff }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200,
      });
    }
    const closeLoan = Number(amount) >= payoff;

    // 2) Resolve borrower user id
    const { data: emp } = await supabase
      .from("employees")
      .select("auth_user_id")
      .eq("email", loan.employee_email)
      .single();
    const { data: unifiedId } = await supabase
      .rpc("get_unified_user_id", { input_email: loan.employee_email });
    const userId = (unifiedId as string | null) || emp?.auth_user_id;
    if (!userId) throw new Error("Could not resolve borrower account");

    // 2b) A wallet repayment bigger than the wallet: the shortfall and its 2.75% access fee come from
    //     overdraft_repayment_position (the balance staff see), and overdraft must be on, unfrozen and have room.
    let overdraftPortion = 0;
    let overdraftFee = 0;
    if (method === "wallet") {
      const { data: pos, error: posErr } = await supabase.rpc("overdraft_repayment_position", { p_user_id: userId, p_amount: Number(amount) });
      if (posErr || !pos) throw new Error("Could not check the wallet for this repayment");
      overdraftPortion = Number(pos.overdraft_portion) || 0;
      overdraftFee = Number(pos.overdraft_fee) || 0;
      const refuse = (error: string, extra: Record<string, unknown> = {}) =>
        new Response(JSON.stringify({ ok: false, error, wallet: Number(pos.wallet) || 0, overdraft_portion: overdraftPortion, overdraft_fee: overdraftFee, ...extra }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200,
        });
      if (pos.ok !== true) return refuse(String(pos.error || "This payment cannot be taken from the wallet."));
      if (overdraftPortion > 0 && uses_overdraft !== true) {
        return refuse(
          `Your wallet does not fully cover this. UGX ${overdraftPortion.toLocaleString()} would come from your overdraft, with a 2.75% access fee of UGX ${overdraftFee.toLocaleString()}. Confirm to continue.`,
          { needs_overdraft: true },
        );
      }
    }

    const ts = Date.now();
    const loanShort = String(loan_id).slice(0, 8);
    const txRef = `LOANREPAY-${method.toUpperCase()}-${loanShort}-${ts}`;

    // 3) Insert ledger debit FIRST. If this fails, we abort — no loan update.
    const { error: ledgerErr } = await supabase.from("ledger_entries").insert({
      user_id: userId,
      entry_type: "LOAN_REPAYMENT",
      amount: -Math.abs(amount),
      reference: txRef,
      source_category: "LOAN_REPAYMENT",
      metadata: {
        description: `Loan repayment via ${method === "wallet" ? "wallet" : method === "cash" ? "cash" : "bank deposit"} (UGX ${amount.toLocaleString()})`,
        loan_id,
        method,
        source: "loan_repayment_out",
        paid_before: Number(loan.paid_amount) || 0,
        close_loan: closeLoan,
        payoff_at_payment: payoff,
        notes: notes || null,
        uses_overdraft: overdraftPortion > 0,
        overdraft_portion: overdraftPortion,
        bypass_treasury_check: true,
      },
    });
    if (ledgerErr) throw new Error(`Ledger insert failed: ${ledgerErr.message}`);

    // 3b) The 2.75% overdraft access fee, posted once per repayment reference. A failure here is retried
    //     once and then reported; it never undoes a repayment that has already left the wallet.
    let overdraftFeeError: string | null = null;
    if (overdraftPortion > 0) {
      const postFee = () => supabase.rpc("overdraft_post_repayment_fee", {
        p_user_id: userId, p_parent_reference: txRef, p_portion: overdraftPortion,
        p_context: { loan_id, purpose: "a loan repayment" },
      });
      let fee = await postFee();
      if (fee.error) fee = await postFee();
      if (fee.error) {
        overdraftFeeError = fee.error.message;
        overdraftFee = 0;
        console.error("[record-loan-repayment] overdraft access fee not posted", txRef, fee.error.message);
      } else {
        overdraftFee = Number(fee.data?.overdraft_fee) || 0;
      }
    }

    // 4) Compute loan totals. A payment that reaches today's payoff closes the
    //    loan even though the scheduled remaining_balance is higher.
    const newPaidAmount = (Number(loan.paid_amount) || 0) + Number(amount);
    const rawRemaining = Math.max(0, (Number(loan.remaining_balance) || Number(loan.total_repayable) || 0) - Number(amount));
    const isFullyPaid = closeLoan || rawRemaining <= 0;
    const newRemaining = isFullyPaid ? 0 : rawRemaining;

    const { error: updErr } = await supabase.from("loans").update({
      paid_amount: newPaidAmount,
      remaining_balance: newRemaining,
      status: isFullyPaid ? "completed" : "active",
      is_defaulted: isFullyPaid ? false : loan.is_defaulted,
      updated_at: new Date().toISOString(),
    }).eq("id", loan_id);
    if (updErr) throw new Error(`Loan update failed: ${updErr.message}`);

    // 5) Mark installments (earliest first)
    const { data: unpaid } = await supabase
      .from("loan_repayments")
      .select("*")
      .eq("loan_id", loan_id)
      .in("status", ["pending", "overdue"])
      .order("due_date", { ascending: true });

    // On full payoff, close every remaining installment even if the
    // discounted amount doesn't cover their scheduled `amount_due`.
    let remaining = Number(amount);
    for (const inst of unpaid || []) {
      if (remaining <= 0 && !isFullyPaid) break;
      const owed = Number(inst.amount_due) - (Number(inst.amount_paid) || 0);
      const payable = isFullyPaid ? owed : Math.min(remaining, owed);
      const newPaid = (Number(inst.amount_paid) || 0) + payable;
      const isPaid = isFullyPaid || newPaid >= Number(inst.amount_due);
      await supabase.from("loan_repayments").update({
        amount_paid: newPaid,
        status: isPaid ? "paid" : inst.status,
        paid_date: isPaid ? new Date().toISOString().split("T")[0] : null,
        payment_reference: txRef,
        deducted_from: method === "wallet" ? "Wallet Repayment" : method === "cash" ? "Cash" : "Bank Deposit",
      }).eq("id", inst.id);
      remaining -= Math.min(remaining, payable);
    }

    return new Response(JSON.stringify({
      ok: true,
      loan_id,
      new_paid_amount: newPaidAmount,
      new_remaining_balance: newRemaining,
      is_fully_paid: isFullyPaid,
      reference: txRef,
      overdraft_portion: overdraftPortion,
      overdraft_fee: overdraftFee,
      ...(overdraftFeeError ? { overdraft_fee_error: overdraftFeeError } : {}),
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (e: any) {
    console.error("[record-loan-repayment]", e?.message || e);
    return new Response(JSON.stringify({ ok: false, error: e?.message || String(e) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  }
});