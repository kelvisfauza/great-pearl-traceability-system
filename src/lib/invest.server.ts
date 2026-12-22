// Invest & Earn for the caller's own wallet from the phone, inside the open vault. Reads are the caller's own
// saved investments; investing and taking money out early go through the website's create-investment and
// investment-early-withdraw services as the caller, so the wallet debit, the payout, the early-exit charge
// and the emails keep one rule set. The phone decides nothing about money itself.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { InvestDeskOutput, InvestSavedOutput } from "./api-schemas/invest";
import {
  EARLY_EXIT_PENALTY,
  INVEST_MINIMUM,
  INVEST_MONTHS,
  INVEST_RATE,
  earlyExit,
  investProblem,
  investmentStateLabel,
  maturityPayout,
  termProgress,
} from "./investEarn";

type Client = SupabaseClient<Database>;
// The investments table and the balance routine are not in the generated types; they are read through the same client.
type Loose = SupabaseClient;
const loose = (supabase: Client) => supabase as unknown as Loose;

type Desk = z.infer<typeof InvestDeskOutput>;
type Saved = z.infer<typeof InvestSavedOutput>;

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;
const num = (value: unknown) => Number(value) || 0;
const REPEAT_WINDOW_MS = 2 * 60_000;

async function own(supabase: Client, userId: string): Promise<{ name: string | null; email: string }> {
  const { data, error } = await loose(supabase).from("employees").select("name, email").eq("auth_user_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(403, "This account cannot use the app.");
  return data as { name: string | null; email: string };
}

async function investable(supabase: Client, email: string): Promise<number> {
  const { data, error } = await loose(supabase).rpc("get_user_balance_safe", { user_email: email });
  if (error) throw error;
  return Math.max(0, num((data as { available_balance?: unknown }[] | null)?.[0]?.available_balance));
}

export async function investDesk(supabase: Client, userId: string, now: Date = new Date()): Promise<Desk> {
  const me = await own(supabase, userId);
  const [available, rows] = await Promise.all([
    investable(supabase, me.email),
    loose(supabase)
      .from("investments")
      .select("id, amount, interest_rate, maturity_months, start_date, maturity_date, status, earned_interest, total_payout, withdrawn_at, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (rows.error) throw rows.error;
  const investments = (rows.data ?? []).map((row) => {
    const figures = {
      amount: num(row.amount),
      interest_rate: num(row.interest_rate),
      maturity_months: num(row.maturity_months),
      start_date: String(row.start_date),
      maturity_date: String(row.maturity_date),
    };
    const state = String(row.status);
    const active = state === "active";
    const term = termProgress(figures, now);
    return {
      id: String(row.id),
      amount: figures.amount,
      rate: figures.interest_rate,
      startedOn: figures.start_date,
      maturesOn: figures.maturity_date,
      state,
      stateLabel: investmentStateLabel(state),
      active,
      daysLeft: active ? term.daysLeft : 0,
      progress: active ? term.progress : 1,
      payoutAtMaturity: maturityPayout(figures.amount, figures.interest_rate).payout,
      earlyExit: active ? earlyExit(figures, now) : null,
      paid: active ? null : { amount: num(row.total_payout), interest: num(row.earned_interest), at: row.withdrawn_at ? String(row.withdrawn_at) : null },
    };
  });
  const growing = investments.filter((entry) => entry.active);
  return {
    available,
    minimum: INVEST_MINIMUM,
    rate: INVEST_RATE,
    months: INVEST_MONTHS,
    earlyPenalty: EARLY_EXIT_PENALTY,
    totalInvested: growing.reduce((sum, entry) => sum + entry.amount, 0),
    expectedReturn: growing.reduce((sum, entry) => sum + entry.payoutAtMaturity, 0),
    investments,
  };
}

/** Locks wallet money into a new investment through the website's service. */
export async function invest(supabase: Client, userId: string, amount: number, now: Date = new Date()): Promise<Saved> {
  const me = await own(supabase, userId);
  const problem = investProblem(amount, await investable(supabase, me.email));
  if (problem) return { ok: false, message: problem };

  // The service takes no reference, so the same amount sent again within two minutes is answered as already saved.
  const recent = await loose(supabase)
    .from("investments")
    .select("id")
    .eq("user_id", userId)
    .eq("amount", amount)
    .gte("created_at", new Date(now.getTime() - REPEAT_WINDOW_MS).toISOString())
    .limit(1);
  if (recent.error) throw recent.error;
  if ((recent.data ?? []).length > 0)
    return { ok: false, message: `You invested ${money(amount)} a moment ago and it is saved. Wait two minutes to invest the same amount again.` };

  const { data, error } = await supabase.functions.invoke("create-investment", {
    body: { amount, employeeName: me.name || me.email, employeeEmail: me.email },
  });
  const answer = (error ? null : data) as { ok?: boolean; error?: string } | null;
  if (error) console.error("Investment not confirmed:", error.message);
  if (answer?.ok !== true)
    return { ok: false, message: answer?.error || "We could not tell whether your investment was saved. Check the list below before trying again." };
  const { payout } = maturityPayout(amount);
  return { ok: true, message: `${money(amount)} is invested for ${INVEST_MONTHS} months. It pays ${money(payout)} into your wallet when it matures.` };
}

/** Takes one of the caller's own growing investments out early through the website's service. */
export async function withdrawEarly(supabase: Client, userId: string, investmentId: string): Promise<Saved> {
  // Read as the caller, so only the caller's own investment is found.
  const found = await loose(supabase).from("investments").select("id, status").eq("id", investmentId).eq("user_id", userId).maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) throw apiError(404, "Investment not found");
  if (found.data.status !== "active") return { ok: false, message: "This investment has already been paid out." };

  const { data, error } = await supabase.functions.invoke("investment-early-withdraw", { body: { investmentId } });
  const answer = (error ? null : data) as { ok?: boolean; error?: string; payout?: unknown; penalty?: unknown; daysElapsed?: unknown } | null;
  if (error) console.error("Early withdrawal not confirmed:", error.message);
  if (answer?.ok !== true)
    return { ok: false, message: answer?.error || "We could not tell whether that went through. Check the list below before trying again." };
  const charge = num(answer.penalty);
  return {
    ok: true,
    message: `${money(num(answer.payout))} is back in your wallet after ${num(answer.daysElapsed)} days${charge > 0 ? `, less an early charge of ${money(charge)}` : ""}.`,
  };
}
