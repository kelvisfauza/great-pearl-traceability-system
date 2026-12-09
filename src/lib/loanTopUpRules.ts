// Top-up rules: block when overdue, deduct installments due within 7 days from the
// top-up money, and roll over only unpaid principal plus interest accrued to date.
export const TOPUP_DUE_WINDOW_DAYS = 7;

export interface TopUpParentLoan {
  loan_amount: number; total_repayable: number; remaining_balance: number;
  start_date: string | null; duration_months: number;
}
export interface TopUpInstallment { id: string; due_date: string; amount_due: number; amount_paid?: number | null; status: string; }

const DAY = 86_400_000;
const dayOf = (s: string) => Date.parse(s.slice(0, 10) + 'T00:00:00Z');

export function assessTopUp(loan: TopUpParentLoan, installments: TopUpInstallment[], todayIso: string, additional: number, evalFee = 0) {
  const today = dayOf(todayIso);
  const open = installments.filter(i => !['paid', 'cancelled', 'waived'].includes(String(i.status).toLowerCase()))
    .map(i => ({ ...i, owed: Math.max(0, Number(i.amount_due) - Number(i.amount_paid || 0)) })).filter(i => i.owed > 0);
  const overdue = open.filter(i => dayOf(i.due_date) < today);
  const dueSoon = open.filter(i => { const d = dayOf(i.due_date); return d >= today && d <= today + TOPUP_DUE_WINDOW_DAYS * DAY; });

  const principal = Number(loan.loan_amount) || 0;
  const total = Number(loan.total_repayable) || principal;
  const totalInterest = Math.max(0, total - principal);
  const paid = Math.max(0, total - (Number(loan.remaining_balance) || 0));
  const principalPaid = total > 0 ? paid * principal / total : 0;
  const interestPaid = total > 0 ? paid * totalInterest / total : 0;
  const termDays = Math.max(1, (Number(loan.duration_months) || 1) * 30);
  const elapsed = loan.start_date ? Math.max(0, Math.floor((today - dayOf(loan.start_date)) / DAY)) : termDays;
  const accrued = Math.min(totalInterest, totalInterest * elapsed / termDays);
  const unpaidPrincipal = Math.max(0, principal - principalPaid);
  const accruedUnpaid = Math.max(0, accrued - interestPaid);
  const rolloverBefore = Math.ceil(unpaidPrincipal + accruedUnpaid);

  const deduction = Math.min(rolloverBefore, Math.ceil(dueSoon.reduce((s, i) => s + i.owed, 0)));
  const rollover = Math.max(0, rolloverBefore - deduction);
  const payout = additional - evalFee - deduction;

  let blocked: string | null = null;
  if (overdue.length) blocked = `You have ${overdue.length} overdue installment(s). Pay them before requesting a top-up.`;
  else if (payout <= 0) blocked = `The top-up must be more than UGX ${(evalFee + deduction).toLocaleString()} to cover the installment due soon${evalFee ? ' and the evaluation fee' : ''}.`;

  return { blocked, overdueCount: overdue.length, deduction, settledIds: deduction > 0 ? dueSoon.map(i => i.id) : [],
    unpaidPrincipal: Math.ceil(unpaidPrincipal), accruedInterest: Math.ceil(accruedUnpaid), rollover,
    newPrincipal: rollover + additional, payout: Math.max(0, payout) };
}
