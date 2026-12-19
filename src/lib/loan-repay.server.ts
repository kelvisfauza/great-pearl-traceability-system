// Repaying the caller's own loan from their own wallet money, inside the open vault. The amount that closes
// the loan, every check and the payment itself are done by the database routines loan_wallet_repayment_quote
// and repay_loan_from_wallet in one step, as the signed-in caller; this file only passes the request on and
// words the answer. Overdraft, mobile money repayment and top-ups stay on the website.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import type { LoanRepaymentDeskOutput, LoanRepaymentOutput } from "./api-schemas/loan-request";

type Client = SupabaseClient<Database>;
type Loose = SupabaseClient;
const loose = (supabase: Client) => supabase as unknown as Loose;

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;
const num = (value: unknown) => Number(value) || 0;

export const LOAN_REPAY_MINIMUM = 500;

type Answer = Record<string, unknown> | null;

export async function loanRepaymentDesk(supabase: Client, loanId: string): Promise<z.infer<typeof LoanRepaymentDeskOutput>> {
  const { data, error } = await loose(supabase).rpc("loan_wallet_repayment_quote", { p_loan_id: loanId });
  if (error) throw error;
  const quote = data as Answer;
  if (quote?.["ok"] !== true) {
    return { ok: false, message: typeof quote?.["message"] === "string" ? quote["message"] : "This loan cannot be repaid here.", payoff: 0, remaining: 0, walletAvailable: 0, minimum: LOAN_REPAY_MINIMUM };
  }
  return { ok: true, message: "", payoff: num(quote["payoff"]), remaining: num(quote["remaining"]), walletAvailable: num(quote["wallet_available"]), minimum: LOAN_REPAY_MINIMUM };
}

export async function repayLoan(
  supabase: Client,
  userId: string,
  entry: { loanId: string; amount: number; reference: string; seenPayoff: number },
): Promise<z.infer<typeof LoanRepaymentOutput>> {
  const { data, error } = await loose(supabase).rpc("repay_loan_from_wallet", {
    p_loan_id: entry.loanId,
    p_amount: entry.amount,
    p_reference: entry.reference,
    p_seen_payoff: entry.seenPayoff,
  });
  // A failed call took nothing: the routine saves everything together or nothing at all.
  if (error) throw error;
  const answer = data as Answer;
  if (answer?.["ok"] !== true) {
    return {
      ok: false,
      message: typeof answer?.["message"] === "string" ? answer["message"] : "The payment was not taken. Please try again.",
      closed: false,
      payoff: answer?.["code"] === "payoff_changed" ? num(answer["payoff"]) : null,
    };
  }
  const closed = answer["is_fully_paid"] === true;
  const paid = num(answer["amount"]);
  const left = num(answer["new_remaining_balance"]);
  const message = closed ? `${money(paid)} paid from your wallet. This loan is now fully repaid.` : `${money(paid)} paid from your wallet. ${money(left)} is still owed on the schedule.`;
  if (answer["already"] === true) return { ok: true, message, closed, payoff: null };

  // The website's confirmation, sent as the caller; the payment stands whatever happens to it.
  try {
    const me = await loose(supabase).from("employees").select("name, email").eq("auth_user_id", userId).maybeSingle();
    if (me.data?.email) {
      const notice = await supabase.functions.invoke("send-transactional-email", {
        body: {
          templateName: "loan-repayment",
          recipientEmail: me.data.email,
          idempotencyKey: `loan-repay-${entry.reference}`,
          templateData: {
            employeeName: me.data.name ?? "",
            installmentNumber: "",
            amountDue: paid.toLocaleString("en-US"),
            amountCollected: paid.toLocaleString("en-US"),
            sources: `Wallet: ${money(paid)}`,
            remainingBalance: left.toLocaleString("en-US"),
            isFullyPaid: closed,
            isVoluntaryPayment: true,
          },
        },
      });
      if (notice.error) console.error("[loan-repay] confirmation failed", notice.error);
    }
  } catch (failure) {
    console.error("[loan-repay] confirmation failed", failure);
  }
  return { ok: true, message, closed, payoff: null };
}
