// Invest & Earn figures shared by the phone's operations. New investments follow the create-investment
// service (minimum, rate, term) and the early-exit figures follow the investment-early-withdraw service, so
// the phone shows what those services will do; the services themselves stay the ones that move money.
export const INVEST_MINIMUM = 100_000;
export const INVEST_RATE = 20; // percent over the whole term, for new investments
export const INVEST_MONTHS = 3;
export const EARLY_EXIT_PENALTY = 0.05; // share of the interest earned so far; the amount invested is never touched

const DAY = 86_400_000;
const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;

export interface InvestmentRow {
  amount: number;
  interest_rate: number;
  maturity_months: number;
  start_date: string; // YYYY-MM-DD
  maturity_date: string; // YYYY-MM-DD
}

/** Why this amount cannot be invested now, or null. */
export function investProblem(amount: number, available: number): string | null {
  if (!Number.isInteger(amount) || amount < INVEST_MINIMUM) return `Minimum investment is ${money(INVEST_MINIMUM)}.`;
  if (amount > available) return `You can invest up to ${money(Math.max(0, available))} from your wallet now.`;
  return null;
}

/** What a new investment pays when it matures. */
export function maturityPayout(amount: number, rate: number = INVEST_RATE): { interest: number; payout: number } {
  const interest = amount * (rate / 100);
  return { interest, payout: amount + interest };
}

/** What taking an investment out today pays, as the early-withdrawal service works it out. */
export function earlyExit(row: InvestmentRow, now: Date = new Date()): { days: number; interest: number; penalty: number; payout: number } {
  const principal = Number(row.amount) || 0;
  const totalDays = (Number(row.maturity_months) || INVEST_MONTHS) * 30;
  const days = Math.max(0, Math.floor((now.getTime() - new Date(row.start_date).getTime()) / DAY));
  const interest = principal * ((Number(row.interest_rate) || 0) / 100) * (Math.min(days, totalDays) / totalDays);
  const penalty = days >= totalDays ? 0 : Math.round(interest * EARLY_EXIT_PENALTY);
  return { days, interest, penalty, payout: Math.max(0, principal + Math.max(0, interest - penalty)) };
}

/** Days still to wait and how far through the term it is (0 to 1). */
export function termProgress(row: InvestmentRow, now: Date = new Date()): { daysLeft: number; progress: number } {
  const start = new Date(row.start_date).getTime();
  const end = new Date(row.maturity_date).getTime();
  const daysLeft = Math.max(0, Math.ceil((end - now.getTime()) / DAY));
  const progress = end > start ? Math.min(1, Math.max(0, (now.getTime() - start) / (end - start))) : 1;
  return { daysLeft, progress };
}

export function investmentStateLabel(state: string): string {
  if (state === "active") return "Growing";
  if (state === "matured") return "Matured";
  if (state === "withdrawn_early") return "Taken out early";
  return state.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}
