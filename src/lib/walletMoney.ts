// The rules for taking money out of, and putting money into, one's own wallet from the phone. They follow the
// website's Withdraw and Deposit forms; the database's own checks on a saved request (frozen wallet, paused
// withdrawals, balance, funding wait) stay the final word.
import { withdrawalServiceCharge } from "./withdrawalServiceCharge";

export const WITHDRAWAL_MINIMUM = 2000;
export const DEPOSIT_MINIMUM = 500;
/** With an active loan and under UGX 10,000 of overdraft, this much must stay in the wallet. */
const LOAN_RESERVE = 10_000;

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;

export interface WalletPosition {
  balance: number;
  /** Money already promised to requests still in progress. */
  pending: number;
  hasLoan: boolean;
  /** Approved overdraft that can still be drawn. */
  overdraft: number;
  /** The part of the wallet an administrator has locked. */
  locked: number;
  /** Overdraft already used against the lock; null when it could not be read, which offers no overdraft. */
  usedAgainstLock: number | null;
}

/** The most that can be asked for now, the service charge included: unlocked own money plus usable overdraft. */
export function withdrawalRoom(position: WalletPosition): number {
  const overdraft = position.balance >= 0 ? Math.max(0, position.overdraft) : 0;
  const reserve = position.hasLoan && overdraft < LOAN_RESERVE ? LOAN_RESERVE : 0;
  const own = Math.max(0, position.balance - position.pending - reserve);
  if (position.locked > 0 && own > 0) {
    const usable = position.usedAgainstLock === null ? 0 : Math.max(0, overdraft - position.usedAgainstLock);
    return Math.max(0, own - position.locked) + usable;
  }
  return own + overdraft;
}

/** "0772123456" or "256772123456" for a Ugandan mobile money number however it was typed, or nothing. */
export function mobileMoneyNumber(typed: string): string | null {
  const digits = typed.replace(/[\s\-+]/g, "");
  return /^(07[045-9]\d{7}|2567[045-9]\d{7})$/.test(digits) ? digits : null;
}

/** The 256… form the deposit service takes. */
export function depositNumber(typed: string): string | null {
  const number = mobileMoneyNumber(typed);
  if (!number) return null;
  return number.startsWith("0") ? `256${number.slice(1)}` : number;
}

export interface WithdrawalLimits {
  perTransaction: number | null;
  daily: number | null;
}

export interface WithdrawalQuote {
  charge: number;
  total: number;
  problem: string | null;
}

/** The charge for an amount and why it cannot be requested, if it cannot. */
export function withdrawalQuote(amount: number, room: number, limits: WithdrawalLimits, usedToday: number): WithdrawalQuote {
  const charge = withdrawalServiceCharge(amount);
  const total = amount + charge;
  const problem = !Number.isFinite(amount) || !Number.isInteger(amount)
    ? "Enter the amount in whole shillings."
    : amount < WITHDRAWAL_MINIMUM
      ? `Minimum withdrawal is ${money(WITHDRAWAL_MINIMUM)}.`
      : total > room
        ? `Not enough for the amount and its service charge. You can use up to ${money(room)} in total.`
        : limits.perTransaction && amount > limits.perTransaction
          ? `Per-transaction limit is ${money(limits.perTransaction)}. Please reduce the amount.`
          : limits.daily && amount > limits.daily - usedToday
            ? `Daily limit is ${money(limits.daily)}. You have used ${money(usedToday)} today (remaining: ${money(Math.max(0, limits.daily - usedToday))}).`
            : null;
  return { charge, total, problem };
}

export function depositProblem(amount: number, phone: string): string | null {
  if (!Number.isFinite(amount) || !Number.isInteger(amount)) return "Enter the amount in whole shillings.";
  if (amount < DEPOSIT_MINIMUM) return `Minimum deposit is ${money(DEPOSIT_MINIMUM)}.`;
  if (amount > 5_000_000) return "That is more than one mobile money deposit can carry. Enter a smaller amount.";
  if (!depositNumber(phone)) return "Enter a valid MTN or Airtel Uganda number.";
  return null;
}

/** Whether withdrawals are paused in Settings right now. */
export function withdrawalPause(control: unknown, now: Date): string | null {
  const setting = (control && typeof control === "object" ? control : {}) as Record<string, unknown>;
  if (setting["disabled"] !== true) return null;
  const until = typeof setting["disabled_until"] === "string" && setting["disabled_until"] ? new Date(setting["disabled_until"]) : null;
  if (until && !Number.isNaN(until.getTime()) && until <= now) return null;
  const reason = typeof setting["disabled_reason"] === "string" ? setting["disabled_reason"].trim() : "";
  return reason || "Withdrawals are temporarily paused. Please try again later.";
}

/** Sunday in Uganda (UTC+3, no daylight saving). */
export const isKampalaSunday = (now: Date) => new Date(now.getTime() + 3 * 60 * 60 * 1000).getUTCDay() === 0;
