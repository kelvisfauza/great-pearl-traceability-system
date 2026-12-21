// Automatic approval for small mobile-money wallet withdrawals (owner rules, Nov 2026).
export const WITHDRAWAL_AUTO_LIMIT = 30000; // inclusive; the service charge is not counted
export const TRANSFER_CATEGORIES = ['INTERNAL_TRANSFER', 'TRANSFER_IN'];
export const POINTS_CATEGORIES = ['SYSTEM_AWARD', 'LOYALTY', 'LOYALTY_REWARD', 'BONUS'];
export const WORK_ACTIVITY_DAYS = 3; // must have signed in or attended within this many days
export const POINTS_ENTRY_TYPES = ['LOYALTY_REWARD', 'BONUS'];

// Points and rewards are unconfirmed until someone has approved them. A Christmas gift is assessed by one
// administrator, approved by another and paid from a treasury account before it reaches the wallet, so it is confirmed.
export function isUnconfirmedPoints(c: { entry_type?: string | null; metadata?: Record<string, unknown> | null }): boolean {
  if (!POINTS_ENTRY_TYPES.includes(String(c.entry_type || ''))) return false;
  const m = c.metadata || {};
  return !(m['type'] === 'christmas_wallet_gift' && !!m['treasury_account'] && !!m['gift_award_id']);
}

export interface WithdrawalAutoInput {
  amount: number;
  fee: number;
  channel: string;
  walletBalance: number;      // ledger balance
  availableBalance: number;   // after pending holds
  recentTransferIn: number;   // fellow-employee transfers received in the review window
  recentUnconfirmedPoints: number; // points/rewards credited in the window with no treasury backing
  otherWithdrawalsToday: number;       // all non-rejected requests, used for monitoring
  automaticWithdrawalsToday: number;  // only prior automatic approvals count toward the daily limit
  payoutBalance: number;      // GosentePay
  payoutFee: number;
  walletFrozen: boolean;
  lockedAmount?: number;      // wallet money held back (employees.wallet_locked_amount); never payable
  employeeActive?: boolean;   // employee record Active and not disabled
  onLeave?: boolean;          // approved leave covers today
  suspended?: boolean;        // active suspension
  daysSinceLastWork?: number | null; // days since last sign-in or attendance; null = never
  limit?: number;          // Settings override of WITHDRAWAL_AUTO_LIMIT
  workDays?: number;       // Settings override of WORK_ACTIVITY_DAYS
  maxPerDay?: number;      // automatic withdrawals allowed per person per day (default 1)
}

export type Decision = { decision: 'approve' | 'manual' | 'reject'; reasons: string[]; watch: boolean };

// get_user_balance_safe includes the newly inserted request in pending holds.
// Put that request back before checking whether its own amount and fee are affordable.
export function availableForCurrentRequest(availableBalance: number, currentRequestAmount: number): number {
  return availableBalance + currentRequestAmount;
}

export function evaluateWithdrawalAutoApproval(i: WithdrawalAutoInput): Decision {
  const need = i.amount + i.fee;
  const beforeLock = Math.min(i.walletBalance, i.availableBalance);
  const locked = Math.max(0, i.lockedAmount ?? 0);
  // Mirrors get_spendable_wallet_balance, which the payout release enforces.
  const usable = beforeLock > 0 && locked > 0 ? Math.max(beforeLock - locked, 0) : beforeLock;
  const limit = i.limit ?? WITHDRAWAL_AUTO_LIMIT;
  const workDays = i.workDays ?? WORK_ACTIVITY_DAYS;
  const maxPerDay = i.maxPerDay ?? 1;
  const watch = i.otherWithdrawalsToday >= maxPerDay;
  if (i.recentTransferIn > 0 && usable - i.recentTransferIn < need) {
    return { decision: 'reject', reasons: ['This withdrawal uses money transferred from a fellow employee'], watch };
  }
  const reasons: string[] = [];
  if (i.amount > limit) reasons.push(`Amount is above UGX ${limit.toLocaleString()}`);
  if (i.channel !== 'MOBILE_MONEY') reasons.push('Only mobile money withdrawals are paid automatically');
  if (i.walletFrozen) reasons.push('Wallet is frozen');
  if (i.employeeActive === false) reasons.push('Employee is not active');
  if (i.suspended) reasons.push('Employee is suspended');
  if (i.onLeave) reasons.push('Employee is on leave');
  if (i.daysSinceLastWork !== undefined && (i.daysSinceLastWork === null || i.daysSinceLastWork > workDays))
    reasons.push(i.daysSinceLastWork === null ? 'No record of the employee working' : `No work activity in the last ${workDays} days`);
  if (usable < need && beforeLock >= need) reasons.push('Part of the wallet is locked and the unlocked part cannot cover the amount and charge');
  else if (usable < need) reasons.push('Wallet cannot cover the amount and charge without overdraft');
  else if (i.recentUnconfirmedPoints > 0 && usable - i.recentUnconfirmedPoints < need) reasons.push('Depends on points or rewards that are not yet confirmed');
  if (i.automaticWithdrawalsToday >= maxPerDay)
    reasons.push(`Employee already used ${i.automaticWithdrawalsToday} automatic withdrawal(s) today`);
  if (i.payoutBalance < i.amount + i.payoutFee) reasons.push('Not enough money on GosentePay');
  return { decision: reasons.length ? 'manual' : 'approve', reasons, watch };
}
