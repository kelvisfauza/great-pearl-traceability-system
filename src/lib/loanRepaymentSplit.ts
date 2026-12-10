// Treasury allocation for an actual loan repayment. The loan terms stay unchanged:
// principal returns to Invest & Earn and interest/penalties belong to Profits.
export interface LoanRepaymentSplitInput {
  payment: number;
  loanAmount: number;
  totalRepayable: number;
  previouslyPaid: number;
  closeLoan?: boolean;
}

export function splitLoanRepayment({
  payment,
  loanAmount,
  totalRepayable,
  previouslyPaid,
  closeLoan = false,
}: LoanRepaymentSplitInput) {
  const amount = Math.max(0, Number(payment) || 0);
  const principal = Math.max(0, Number(loanAmount) || 0);
  const total = Math.max(0, Number(totalRepayable) || 0);
  const paidBefore = Math.max(0, Number(previouslyPaid) || 0);

  if (total < principal || total === 0) {
    const principalPart = Math.min(amount, Math.max(0, principal - paidBefore));
    return { principal: principalPart, interest: amount - principalPart };
  }

  const principalBefore = Math.round(Math.min(paidBefore, total) * principal / total);
  const principalAfter = closeLoan
    ? principal
    : Math.round(Math.min(paidBefore + amount, total) * principal / total);
  const principalPart = Math.min(amount, Math.max(0, principalAfter - principalBefore));

  return { principal: principalPart, interest: amount - principalPart };
}
