// Automatic approval for small mobile-money wallet withdrawals (owner rules, Nov 2026).
export const WITHDRAWAL_AUTO_LIMIT = 30000; // inclusive; the service charge is not counted
export const TRANSFER_CATEGORIES = ['INTERNAL_TRANSFER', 'TRANSFER_IN'];
export const POINTS_CATEGORIES = ['SYSTEM_AWARD', 'LOYALTY', 'LOYALTY_REWARD', 'BONUS'];
export const WORK_ACTIVITY_DAYS = 3; // must have signed in or attended within this many days
export const POINTS_ENTRY_TYPES = ['LOYALTY_REWARD', 'BONUS'];

// Salary rule (owner, 23 Dec 2026): once a salary is in the wallet, up to this share of it may be sent to the
// phone without approval, above the small-amount limit too. Every automatic [REDACTED]al since that pay counts.
export const SALARY_AUTO_PERCENT = 50;
export const SALARY_RULE_DAYS = 31;      // the allowance ends this many days after the pay
export const SALARY_SAME_PAY_DAYS = 3;   // salaries released within this many days of the latest count as one pay
type LedgerRow = { amount?: number | string | null; source_category?: string | null; reference?: string | null; created_at?: string | null };
// A salary paid by payroll: reference SAL-<payment id>. Salary advances (SALARY-ADVANCE-...) are not salary.
export const isSalaryCredit = (c: LedgerRow): boolean =>
  c.source_category === 'SALARY' && String(c.reference || '').startsWith('SAL-') && Number(c.amount || 0) > 0;

export function latestSalaryPay(rows: LedgerRow[], nowMs: number): { total: number; since: string } | null {
  const pays = rows.filter(isSalaryCredit).filter(c => c.created_at && new Date(c.created_at).getTime() <= nowMs)
    .sort((a, b) => new Date(a.created_at!).getTime() - new Date(b.created_at!).getTime());
  const last = pays[pays.length - 1];
  if (!last) return null;
  const lastMs = new Date(last.created_at!).getTime();
  if (nowMs - lastMs > SALARY_RULE_DAYS * 86400_000) return null;
  const group = pays.filter(c => lastMs - new Date(c.created_at!).getTime() <= SALARY_SAME_PAY_DAYS * 86400_000);
  return { total: group.reduce((s, c) => s + Number(c.amount), 0), since: group[0]!.created_at! };
}

// Salary money that can still be in the wallet: every later debit uses it up first.
// Rows are everything on the wallet since the pay; at the same instant the credit is counted before the debit.
export function salaryStillHeld(rows: LedgerRow[]): number {
  const sorted = [...rows].sort((a, b) =>
    new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime() || Number(b.amount || 0) - Number(a.amount || 0));
  let left = 0;
  for (const c of sorted) {
    const a = Number(c.amount || 0);
    if (isSalaryCredit(c)) left += a; else if (a < 0) left = Math.max(0, left + a);
  }
  return left;
}

// What is left of the salary allowance after the automatic [REDACTED]als already made since the pay.
export function salaryAutoRoom(salaryTotal: number, percent: number, automaticSincePay: number): number {
  return Math.max(0, Math.floor(salaryTotal * percent / 100) - Math.max(0, automaticSincePay));
}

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
  salaryRoom?: number;     // salary allowance left (salaryAutoRoom); absent or 0 = salary rule does not apply
  salaryHeld?: number;     // salary money still in the wallet (salaryStillHeld)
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
  const salaryRoom = Math.max(0, i.salaryRoom ?? 0);
  const withinSalary = salaryRoom > 0 && i.amount <= salaryRoom && i.amount <= Math.max(0, i.salaryHeld ?? 0);
  if (i.amount > limit && !withinSalary) reasons.push(salaryRoom > 0
    ? `Amount is above UGX ${limit.toLocaleString()} and above the salary allowance left (UGX ${Math.min(salaryRoom, Math.max(0, i.salaryHeld ?? 0)).toLocaleString()})`
    : `Amount is above UGX ${limit.toLocaleString()}`);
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
