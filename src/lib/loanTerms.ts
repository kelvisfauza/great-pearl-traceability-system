// The staff loan terms and conditions, shared by the website's signing dialog and the phone's loan request.
// Change the wording here only together with LOAN_TERMS_VERSION, which is saved on every signed loan.
export const LOAN_TERMS_VERSION = 'v2026.08';

export interface LoanTermsApplication {
  loanTypeLabel: string;
  loanType: string;
  requestedAmount: number;
  evaluationFee: number;
  riskCoverFee?: number;
  principal: number;
  monthlyRate: number;
  dailyRate: number;
  maxRate: number;
  durationMonths: number;
  frequency: string;
  numInstallments: number;
  installmentAmount: number;
  totalInterest: number;
  totalRepayable: number;
  firstRepaymentDate: string;
  borrowerName: string;
  borrowerEmail: string;
  borrowerPhone?: string;
  borrowerPosition?: string;
  borrowerDepartment?: string;
  borrowerSalary?: number;
  guarantors: { name: string; email?: string; phone?: string }[];
  purpose?: string;
}

const fmt = (n: number) => `UGX ${Math.round(n || 0).toLocaleString()}`;

export const buildLoanTerms = (a: LoanTermsApplication): { title: string; body: string }[] => [
  {
    title: '1. Parties & Nature of the Facility',
    body: `This agreement is between YEDA Coffee Company Limited (trading as Great Agro Coffee), P.O Box 431420, Kasese, Uganda ("the Company", "Lender") and ${a.borrowerName} (${a.borrowerEmail}), an employee of the Company ("the Borrower"). The facility is a ${a.loanTypeLabel} of ${fmt(a.principal)} advanced strictly as an employee staff facility and is not a public or commercial banking product.`,
  },
  {
    title: '2. Principal, Fees & Interest',
    body: `The requested amount is ${fmt(a.requestedAmount)}. A non-refundable evaluation/processing fee of ${fmt(a.evaluationFee)} is capitalised into the principal${a.riskCoverFee ? `. A non-refundable risk cover fee of ${fmt(a.riskCoverFee)}, set by the evaluation risk score, is deducted from the amount paid out and held in the Loan Insurance Reserve, so the borrower receives ${fmt(a.requestedAmount - a.riskCoverFee)}` : ''}, bringing the contractual principal to ${fmt(a.principal)}. Interest accrues at ${a.monthlyRate}% per month (approximately ${a.dailyRate.toFixed(3)}% per day) on a flat basis, with total interest over the life of the loan capped at ${a.maxRate}% of principal. Total interest payable on this facility is ${fmt(a.totalInterest)} and the total amount repayable is ${fmt(a.totalRepayable)}.`,
  },
  {
    title: '3. Repayment Schedule',
    body: `Repayment is ${a.frequency} in ${a.numInstallments} installment(s) of approximately ${fmt(a.installmentAmount)} each over ${a.durationMonths} month(s). The first repayment falls due on ${a.firstRepaymentDate}. The Borrower authorises the Company to collect installments automatically from the Borrower's system wallet, salary, allowances, bonuses, per diem, loyalty balance and any other credit due to the Borrower, on or after each due date, without further notice.`,
  },
  {
    title: '4. Salary & Wallet Deduction Mandate',
    body: `The Borrower irrevocably authorises the Company to deduct amounts due from monthly salary at payroll run, and to debit the Borrower's wallet at any time a due installment remains unpaid. Where the wallet has insufficient funds, the Borrower consents to an overdraft being created on the wallet to settle the installment, together with the applicable overdraft access fee and daily overdraft charges as published in the system.`,
  },
  {
    title: '5. Late Payment & Default',
    body: `A late payment penalty of 20% of the overdue installment applies for each overdue week, to a maximum of two weeks (40%). A loan remains in arrears until the full overdue amount plus penalties is cleared. Persistent non-payment renders the entire outstanding balance immediately due and payable, marks the Borrower as a defaulter in the system, and blocks the Borrower from all future facilities, bonuses, investment products and salary advances until cleared.`,
  },
  {
    title: '6. Guarantors & Recovery',
    body: a.guarantors.length
      ? `This facility is guaranteed by ${a.guarantors.map(g => `${g.name}${g.phone ? ` (${g.phone})` : ''}`).join(' and ')}. Each guarantor accepts joint and several liability for the full outstanding balance. Where the Borrower fails to pay, the Company may recover the outstanding amount, in sequence, from the guarantors' wallets, salaries and other entitlements without prior notice. The Borrower indemnifies the Company against any dispute arising from such recovery and accepts a 10% penalty on the recovered amount where recovery from a guarantor is successfully appealed by that guarantor.`
      : 'This facility is unsecured and requires no guarantor; recovery is made directly from the Borrower\'s salary and wallet.',
  },
  {
    title: '7. Early Repayment',
    body: 'The Borrower may repay early at any time via mobile money or wallet. Early settlement is computed on daily pro-rata interest for the days the funds were actually held, so early repayment reduces the interest payable. The capitalised evaluation fee is never refundable.',
  },
  {
    title: '8. Evaluation, Limits & Accuracy of Information',
    body: 'The approved limit is set by the Company\'s automated credit evaluation, which considers salary, tenure, wallet behaviour, existing debt, repayment history, guarantor capacity and guarantor conduct. The Borrower warrants that all information supplied (including business purpose, guarantor consent and contact details) is true and complete. False or misleading information is grounds for immediate cancellation, recall of the full balance and disciplinary action.',
  },
  {
    title: '9. Business Loan Specific Conditions',
    body: 'For the Employee Business Loan, funds must be used for the stated income-generating activity and not for onward lending. The limit is derived from the combined capacity of two qualifying guarantors, not from salary alone. The Company may request evidence of the business activity at any time. Guarantors with defaults, overdue loans or negative wallets do not qualify.',
  },
  {
    title: '10. Exit, Termination & Set-Off',
    body: 'If the Borrower resigns, is terminated, abandons duty or their contract expires while any balance remains outstanding, the entire balance becomes immediately due and the Company may set it off in full against final salary, gratuity, leave pay, wallet balance and any other terminal benefits, with the shortfall remaining recoverable from the Borrower and the guarantors.',
  },
  {
    title: '11. Data, Notifications & Records',
    body: 'The Borrower consents to the processing of their employment, payroll, wallet and repayment data for credit assessment and recovery, and to receiving SMS and email notices about this loan. System-generated records, ledgers and statements are conclusive evidence of amounts owing in the absence of manifest error. Electronic acceptance of these terms carries the same legal effect as a handwritten signature.',
  },
  {
    title: '12. Governing Law & Disputes',
    body: 'This agreement is governed by the laws of the Republic of Uganda. Disputes are first referred to the Company\'s internal loan appeals panel; if unresolved within 30 days, either party may pursue the matter before the competent courts of Uganda.',
  },
];
