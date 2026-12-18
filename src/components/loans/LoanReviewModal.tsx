import { escapeHtml } from "@/lib/escapeHtml";
import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { CheckCircle, XCircle, User, Wallet, Shield, Calendar, AlertTriangle, TrendingUp, Banknote, Printer, HandCoins, Brain } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { computeLoanTerms, LOAN_TYPE_CONFIG, type LoanType, type RepaymentFrequency } from '@/lib/loanMath';


export interface LoanTermsRevision {
  amount: number;
  months: number;
  frequency: RepaymentFrequency;
  totalRepayable: number;
  installment: number;
  numInstallments: number;
  note: string;
}

interface LoanReviewModalProps {
  loan: any;
  open: boolean;
  onClose: () => void;
  onApprove: (loanId: string) => void;
  onReject: (loanId: string, reason: string) => void;
  onCounterOffer?: (loanId: string, amount: number, comments: string) => void;
  onReviseTerms?: (loanId: string, revision: LoanTermsRevision) => void;
  onRecordPaperSignature?: (loanId: string) => void;
  submitting: boolean;
}

const LoanReviewModal = ({ loan, open, onClose, onApprove, onReject, onCounterOffer, onReviseTerms, onRecordPaperSignature, submitting }: LoanReviewModalProps) => {
  const [rejectionReason, setRejectionReason] = useState('');
  const [counterOfferAmount, setCounterOfferAmount] = useState('');
  const [counterOfferComments, setCounterOfferComments] = useState('');
  const [showCounterOffer, setShowCounterOffer] = useState(false);
  const [showRevise, setShowRevise] = useState(false);
  const [revAmount, setRevAmount] = useState('');
  const [revMonths, setRevMonths] = useState('');
  const [revFreq, setRevFreq] = useState<RepaymentFrequency>('monthly');
  const [revNote, setRevNote] = useState('');
  const [borrowerDetails, setBorrowerDetails] = useState<any>(null);
  const [guarantorDetails, setGuarantorDetails] = useState<any>(null);
  const [guarantor2Details, setGuarantor2Details] = useState<any>(null);
  const [borrowerLoans, setBorrowerLoans] = useState<any[]>([]);
  const [guarantorLoans, setGuarantorLoans] = useState<any[]>([]);
  const [borrowerLedger, setBorrowerLedger] = useState<any[]>([]);
  const [borrowerWalletBalance, setBorrowerWalletBalance] = useState(0);
  const [guarantorWalletBalance, setGuarantorWalletBalance] = useState(0);
  const [evaluation, setEvaluation] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (open && loan) {
      fetchReviewData();
      setShowRevise(false);
      setRevAmount(String(loan.loan_amount ?? ''));
      setRevMonths(String(loan.duration_months ?? ''));
      setRevFreq((loan.repayment_frequency || 'monthly') as RepaymentFrequency);
      setRevNote('');
    }
  }, [open, loan]);


  const fetchReviewData = async () => {
    if (!loan) return;
    setLoading(true);
    setEvaluation(null);
    try {
      // Fetch the AI/system evaluation report attached to this loan (by applied_loan_id
      // or, if not yet linked, the most recent evaluation for this borrower).
      let evalRow: any = null;
      const { data: byLoan, error: byLoanErr } = await supabase
        .from('loan_evaluations')
        .select('*')
        .eq('applied_loan_id', loan.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (byLoanErr) console.warn('[LoanReview] eval by loan error:', byLoanErr);
      evalRow = byLoan;
      if (!evalRow && loan.employee_email) {
        const { data: byEmail, error: byEmailErr } = await supabase
          .from('loan_evaluations')
          .select('*')
          .eq('employee_email', loan.employee_email)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (byEmailErr) console.warn('[LoanReview] eval by email error:', byEmailErr);
        evalRow = byEmail;
      }
      console.log('[LoanReview] evaluation loaded:', evalRow?.id, evalRow?.decision);
      setEvaluation(evalRow);

      // Fetch borrower employee details
      const { data: borrower } = await supabase
        .from('employees')
        .select('name, email, phone, salary, department, position, join_date, auth_user_id, address, emergency_contact, employee_id, status, role')
        .eq('email', loan.employee_email)
        .single();
      setBorrowerDetails(borrower);

      // Fetch guarantor employee details
      if (loan.guarantor_email) {
        const { data: guarantor } = await supabase
          .from('employees')
          .select('name, email, phone, salary, department, position, join_date, auth_user_id, employee_id, status, role')
          .eq('email', loan.guarantor_email)
          .single();
        setGuarantorDetails(guarantor);

        // Fetch guarantor wallet balance
        if (guarantor?.auth_user_id) {
          const { data: gUserId } = await supabase.rpc('get_unified_user_id', { input_email: loan.guarantor_email });
          const gUid = gUserId || guarantor.auth_user_id;
          const { data: gWalletLedger } = await supabase
            .from('ledger_entries')
            .select('amount, entry_type')
            .eq('user_id', gUid)
            .in('entry_type', ['LOYALTY_REWARD', 'BONUS', 'DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT', 'MONTHLY_SALARY', 'PAYOUT']);
          const gBal = (gWalletLedger || []).reduce((sum: number, e: any) => sum + Number(e.amount), 0);
          setGuarantorWalletBalance(gBal);
        }
      }

      if (loan.guarantor2_email) {
        const { data: g2 } = await supabase
          .from('employees')
          .select('name, email, phone, salary, department, position')
          .eq('email', loan.guarantor2_email)
          .maybeSingle();
        setGuarantor2Details(g2);
      } else {
        setGuarantor2Details(null);
      }

      // Fetch borrower's loan history
      const { data: bLoans } = await supabase
        .from('loans')
        .select('*')
        .eq('employee_email', loan.employee_email)
        .neq('id', loan.id)
        .order('created_at', { ascending: false })
        .limit(10);
      setBorrowerLoans(bLoans || []);

      // Fetch guarantor's active loans (as borrower AND as guarantor)
      if (loan.guarantor_email) {
        const { data: gLoans } = await supabase
          .from('loans')
          .select('*')
          .or(`employee_email.eq.${loan.guarantor_email},guarantor_email.eq.${loan.guarantor_email}`)
          .in('status', ['active', 'pending_admin', 'pending_guarantor'])
          .order('created_at', { ascending: false });
        setGuarantorLoans(gLoans || []);
      }

      // Fetch borrower's recent ledger activity and compute loyalty wallet balance
      if (borrower?.auth_user_id) {
        const { data: userId } = await supabase.rpc('get_unified_user_id', { input_email: loan.employee_email });
        const uid = userId || borrower.auth_user_id;
        
        // Fetch recent ledger for display
        const { data: ledger } = await supabase
          .from('ledger_entries')
          .select('*')
          .eq('user_id', uid)
          .order('created_at', { ascending: false })
          .limit(15);
        setBorrowerLedger(ledger || []);

        // Use the authoritative RPC — summing ledger_entries client-side hits Supabase's
        // 1000-row limit for active users and produces inflated balances.
        const { data: bal } = await supabase.rpc('get_effective_wallet_balance', { p_user_id: uid });
        setBorrowerWalletBalance(Number(bal) || 0);
      }
    } catch (err) {
      console.error('Error fetching review data:', err);
    } finally {
      setLoading(false);
    }
  };

  if (!loan) return null;

  const existingActiveLoans = borrowerLoans.filter(l => ['active', 'pending_admin', 'pending_guarantor'].includes(l.status));
  const totalOutstanding = existingActiveLoans.reduce((sum, l) => sum + (l.remaining_balance || 0), 0);
  const totalMonthlyObligations = existingActiveLoans
    .filter(l => l.status === 'active')
    .reduce((sum, l) => sum + (l.monthly_installment || 0), 0);

  // Live recomputation of revised terms (admin "Adjust terms" panel)
  const loanTypeKey = (loan.loan_type || 'quick') as LoanType;
  const loanTypeCfg = LOAN_TYPE_CONFIG[loanTypeKey] || LOAN_TYPE_CONFIG.quick;
  const revisedTerms = computeLoanTerms(
    Number(revAmount) || 0,
    loanTypeKey,
    Number(revMonths) || 0,
    revFreq,
    borrowerDetails?.salary || 0,
  );
  const revisionChanged =
    Number(revAmount) !== Number(loan.loan_amount) ||
    Number(revMonths) !== Number(loan.duration_months) ||
    revFreq !== (loan.repayment_frequency || 'monthly');
  const revisionValid =
    revisionChanged &&
    Number(revAmount) > 0 &&
    Number(revMonths) > 0 &&
    Number(revMonths) <= (loanTypeCfg.maxMonths ?? 12) &&
    revNote.trim().length >= 5;

  const isWeekly = loan.repayment_frequency === 'weekly';

  const isBullet = loan.repayment_frequency === 'bullet';
  const numInstallments = isWeekly 
    ? (loan.total_weeks || Math.ceil((loan.duration_months * 30) / 7))
    : (isBullet ? 1 : loan.duration_months);
  const installmentAmount = loan.monthly_installment || Math.ceil(loan.total_repayable / numInstallments);
  const totalMonthlyAfterApproval = totalMonthlyObligations + (isWeekly ? installmentAmount * 4 : installmentAmount);
  const salary = borrowerDetails?.salary || 0;
  const debtToIncomeRatio = salary > 0 ? ((totalMonthlyAfterApproval / salary) * 100).toFixed(1) : 'N/A';
  const loanLimit = salary * 5;
  const availableLoanLimit = Math.max(0, loanLimit - totalOutstanding);

  const tenureMonths = borrowerDetails?.join_date
    ? Math.floor((Date.now() - new Date(borrowerDetails.join_date).getTime()) / (1000 * 60 * 60 * 24 * 30))
    : 0;

  const guarantorTenureMonths = guarantorDetails?.join_date
    ? Math.floor((Date.now() - new Date(guarantorDetails.join_date).getTime()) / (1000 * 60 * 60 * 24 * 30))
    : 0;

  // Generate repayment schedule preview (flat interest)
  const repaymentSchedule: any[] = [];
  const startDate = new Date();
  if (isWeekly) {
    const totalInterestAmt = loan.total_repayable - loan.loan_amount;
    const weeklyInterestPortion = Math.round(totalInterestAmt / numInstallments);
    const weeklyPrincipalPortion = Math.round(loan.loan_amount / numInstallments);
    let balance = loan.loan_amount;
    for (let i = 1; i <= numInstallments; i++) {
      const dueDate = new Date(startDate);
      dueDate.setDate(dueDate.getDate() + (i * 7));
      const isLast = i === numInstallments;
      const principalPart = isLast ? balance : weeklyPrincipalPortion;
      const interestPart = isLast ? (totalInterestAmt - weeklyInterestPortion * (numInstallments - 1)) : weeklyInterestPortion;
      const amt = principalPart + interestPart;
      repaymentSchedule.push({
        installment: i,
        dueDate: dueDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
        amount: Math.ceil(amt),
        interest: interestPart,
        principal: Math.max(0, principalPart),
        balance: Math.max(0, Math.round(balance - principalPart)),
        source: 'Weekly deduction',
      });
      balance = Math.max(0, balance - principalPart);
    }
  } else {
    for (let i = 1; i <= loan.duration_months; i++) {
      const dueDate = new Date(startDate);
      dueDate.setDate(dueDate.getDate() + (i * 30));
      repaymentSchedule.push({
        installment: i,
        dueDate: dueDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
        amount: installmentAmount,
        source: 'Salary deduction',
      });
    }
  }

  // Risk indicators
  const riskFlags: { label: string; severity: 'high' | 'medium' | 'low' }[] = [];
  if (Number(debtToIncomeRatio) > 50) riskFlags.push({ label: `Debt-to-income ratio: ${debtToIncomeRatio}%`, severity: 'high' });
  else if (Number(debtToIncomeRatio) > 30) riskFlags.push({ label: `Debt-to-income ratio: ${debtToIncomeRatio}%`, severity: 'medium' });
  if (existingActiveLoans.length >= 2) riskFlags.push({ label: `${existingActiveLoans.length} existing active loans`, severity: 'high' });
  if (tenureMonths < 3) riskFlags.push({ label: `Short tenure: ${tenureMonths} months`, severity: 'high' });
  else if (tenureMonths < 6) riskFlags.push({ label: `Tenure: ${tenureMonths} months`, severity: 'medium' });
  if (borrowerWalletBalance < 0) riskFlags.push({ label: `Negative wallet: UGX ${borrowerWalletBalance.toLocaleString()}`, severity: 'high' });
  if (loan.loan_amount > salary * 5) riskFlags.push({ label: 'Loan exceeds 5x salary', severity: 'medium' });

  const paidOffLoans = borrowerLoans.filter(l => l.status === 'paid_off' || l.status === 'completed');

  const handlePrint = () => {
    const riskHtml = riskFlags.length > 0 ? `
      <div class="risk-box">
        <strong>⚠ Risk Indicators:</strong>
        ${riskFlags.map(f => `<span class="risk-badge ${escapeHtml(f.severity)}">${escapeHtml(f.label)}</span>`).join(' ')}
      </div>
    ` : '<div style="color:green;font-weight:bold;margin-bottom:10px;">✅ No major risk flags detected</div>';

    const factors = (evaluation?.factors && typeof evaluation.factors === 'object') ? evaluation.factors : {};
    const history = (evaluation?.history_summary && typeof evaluation.history_summary === 'object') ? evaluation.history_summary : {};
    const factorRows = Object.entries(factors).map(([k, v]) => `
      <tr><td style="text-transform:capitalize">${escapeHtml(k.replace(/_/g, ' '))}</td><td>${escapeHtml(typeof v === 'object' ? JSON.stringify(v) : String(v))}</td></tr>
    `).join('');
    const historyRows = Object.entries(history).map(([k, v]) => `
      <tr><td style="text-transform:capitalize">${escapeHtml(k.replace(/_/g, ' '))}</td><td>${escapeHtml(typeof v === 'object' ? JSON.stringify(v) : String(v))}</td></tr>
    `).join('');
    const evalHtml = evaluation ? `
      <div class="section">
        <div class="section-title">🧠 System Evaluation Report</div>
        <div class="grid grid-4">
          <div><div class="label">Decision</div><div class="value" style="text-transform:uppercase;color:${escapeHtml(evaluation.decision === 'approve' ? '#28a745' : evaluation.decision === 'deny' ? '#dc3545' : '#e67e22')}">${escapeHtml(evaluation.decision || '—')}</div></div>
          <div><div class="label">Risk Score</div><div class="value">${escapeHtml(evaluation.risk_score ?? '—')} / 100</div></div>
          <div><div class="label">Recommended Amount</div><div class="value">UGX ${(evaluation.recommended_amount || 0).toLocaleString()}</div></div>
          <div><div class="label">Max Limit</div><div class="value">UGX ${(evaluation.max_limit || 0).toLocaleString()}</div></div>
          <div><div class="label">Recommended Type</div><div class="value">${escapeHtml(evaluation.recommended_loan_type || '—')}</div></div>
          <div><div class="label">Recommended Duration</div><div class="value">${escapeHtml(evaluation.recommended_duration_months || '—')} month(s)</div></div>
          <div><div class="label">Evaluated On</div><div class="value">${escapeHtml(evaluation.created_at ? new Date(evaluation.created_at).toLocaleDateString('en-GB') : '—')}</div></div>
          <div><div class="label">Valid Until</div><div class="value">${escapeHtml(evaluation.valid_until ? new Date(evaluation.valid_until).toLocaleDateString('en-GB') : '—')}</div></div>
        </div>
        ${factorRows ? `<div style="margin-top:8px"><strong>Decision Factors</strong><table><tbody>${factorRows}</tbody></table></div>` : ''}
        ${historyRows ? `<div style="margin-top:8px"><strong>History & Behaviour Summary</strong><table><tbody>${historyRows}</tbody></table></div>` : ''}
      </div>
    ` : '';

    const scheduleRows = repaymentSchedule.map((r: any) => `
      <tr>
        <td>${r.installment}</td>
        <td>${r.dueDate}</td>
        <td class="amount">${r.interest != null ? r.interest.toLocaleString() : '—'}</td>
        <td class="amount">${r.principal != null ? r.principal.toLocaleString() : '—'}</td>
        <td class="amount" style="font-weight:600">${r.amount.toLocaleString()}</td>
        <td class="amount">${r.balance != null ? r.balance.toLocaleString() : '—'}</td>
      </tr>
    `).join('');

    const walletRows = borrowerLedger.slice(0, 8).map((e: any) => `
      <tr>
        <td>${escapeHtml(e.entry_type?.replace(/_/g, ' '))}</td>
        <td>${new Date(e.created_at).toLocaleDateString('en-GB')}</td>
        <td class="amount" style="color:${escapeHtml(e.amount >= 0 ? '#28a745' : '#dc3545')}">${escapeHtml(e.amount >= 0 ? '+' : '')}${escapeHtml(e.amount?.toLocaleString())}</td>
      </tr>
    `).join('');

    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`<html><head><title>Loan Review - ${escapeHtml(loan.employee_name)}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 20px; color: #1a1a1a; font-size: 12px; line-height: 1.4; }
      .header { text-align: center; border-bottom: 2px solid #1a365d; padding-bottom: 12px; margin-bottom: 16px; }
      .header h1 { font-size: 18px; color: #1a365d; margin: 0 0 2px; text-transform: uppercase; }
      .header h2 { font-size: 13px; color: #555; margin: 0; font-weight: normal; }
      .header .date { font-size: 10px; color: #999; margin-top: 4px; }
      .section { margin-bottom: 14px; break-inside: avoid; }
      .section-title { font-size: 13px; font-weight: bold; padding: 5px 8px; background: #f0f4ff; border-left: 3px solid #1a365d; margin-bottom: 8px; }
      .grid { display: grid; gap: 4px 20px; font-size: 12px; }
      .grid-2 { grid-template-columns: 1fr 1fr; }
      .grid-3 { grid-template-columns: 1fr 1fr 1fr; }
      .grid-4 { grid-template-columns: 1fr 1fr 1fr 1fr; }
      .grid .label { color: #666; font-size: 10px; }
      .grid .value { font-weight: 600; margin-bottom: 4px; }
      table { width: 100%; border-collapse: collapse; font-size: 11px; margin: 6px 0; }
      th { background: #f3f3f3; padding: 5px 6px; border: 1px solid #ddd; text-align: left; font-weight: 600; font-size: 10px; }
      td { padding: 4px 6px; border: 1px solid #ddd; }
      tr:nth-child(even) { background: #fafafa; }
      .amount { text-align: right; }
      .risk-box { background: #fff3cd; border: 1px solid #ffc107; padding: 8px; border-radius: 4px; margin-bottom: 12px; font-size: 11px; }
      .risk-badge { display: inline-block; padding: 2px 6px; border-radius: 3px; margin: 2px; font-size: 10px; }
      .risk-badge.high { background: #f8d7da; color: #721c24; }
      .risk-badge.medium { background: #fff3cd; color: #856404; }
      .risk-badge.low { background: #d4edda; color: #155724; }
      .affordability { background: #f8f9fa; padding: 8px; border-radius: 4px; margin-top: 8px; }
      .recovery-note { background: #e8f4fd; border: 1px solid #bee5eb; padding: 8px; border-radius: 4px; font-size: 11px; margin-top: 8px; }
      .penalty-note { background: #fff3cd; border: 1px solid #ffc107; padding: 8px; border-radius: 4px; font-size: 11px; margin-top: 8px; }
      .signatures { display: flex; justify-content: space-between; margin-top: 30px; font-size: 11px; }
      .signatures div { text-align: center; flex: 1; margin: 0 15px; }
      .sig-line { border-top: 1px solid #000; margin: 20px auto 6px; width: 140px; }
      .footer { text-align: center; font-size: 9px; color: #999; border-top: 1px solid #ddd; padding-top: 8px; margin-top: 20px; }
      .text-red { color: #dc3545; }
      .text-green { color: #28a745; }
      .text-orange { color: #e67e22; }
      @media print { body { padding: 0; } }
    </style></head><body>
      <div class="header">
        <h1>GREAT AGRO COFFEE</h1>
        <p style="font-size:12px;font-weight:bold;color:#1a5632;margin:2px 0;">A Member of YEDA Coffee Company Limited</p>
        <p style="font-size:11px;color:#666;margin:2px 0;">P.O Box 431420, Kasese, Uganda</p>
        <h2>Loan Application Review Report</h2>
        <div class="date">Generated: ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} at ${new Date().toLocaleTimeString()}</div>
      </div>

      ${riskHtml}

      ${evalHtml}

      <div class="section">
        <div class="section-title">📋 Loan Request Details</div>
        <div class="grid grid-4">
          <div><div class="label">Loan Type</div><div class="value">${escapeHtml(loan.loan_type === 'business' ? 'Business' : loan.loan_type === 'long_term' ? 'Long-Term' : 'Quick')} Loan</div></div>
          <div><div class="label">Principal Amount</div><div class="value">UGX ${escapeHtml(loan.loan_amount?.toLocaleString())}</div></div>
          <div><div class="label">Interest Rate</div><div class="value">${isWeekly ? `${(loan.daily_interest_rate || 0).toFixed(3)}%/day` : `${escapeHtml(loan.interest_rate)}%/month`}</div></div>
          <div><div class="label">Duration</div><div class="value">${escapeHtml(loan.duration_months)} month(s) / ${numInstallments} ${isWeekly ? 'weeks' : 'months'}</div></div>
          <div><div class="label">Total Interest</div><div class="value">UGX ${(loan.total_repayable - loan.loan_amount)?.toLocaleString()}</div></div>
          <div><div class="label">Total Repayable</div><div class="value">UGX ${escapeHtml(loan.total_repayable?.toLocaleString())}</div></div>
          <div><div class="label">${isWeekly ? 'Weekly' : 'Monthly'} Installment</div><div class="value">UGX ${installmentAmount?.toLocaleString()}</div></div>
          <div><div class="label">Repayment Method</div><div class="value">${isWeekly ? 'Weekly (Flat Interest)' : 'Monthly'}</div></div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">👤 Borrower Profile</div>
        <div class="grid grid-3">
          <div><div class="label">Full Name</div><div class="value">${escapeHtml(loan.employee_name)}</div></div>
          <div><div class="label">Email</div><div class="value">${escapeHtml(loan.employee_email)}</div></div>
          <div><div class="label">Phone</div><div class="value">${escapeHtml(borrowerDetails?.phone || '—')}</div></div>
          <div><div class="label">Position</div><div class="value">${escapeHtml(borrowerDetails?.position || '—')}</div></div>
          <div><div class="label">Department</div><div class="value">${escapeHtml(borrowerDetails?.department || '—')}</div></div>
          <div><div class="label">Employment Tenure</div><div class="value">${tenureMonths} months</div></div>
          <div><div class="label">Monthly Salary</div><div class="value">UGX ${salary.toLocaleString()}</div></div>
          <div><div class="label">Wallet Balance</div><div class="value ${borrowerWalletBalance < 0 ? 'text-red' : ''}">UGX ${Math.abs(borrowerWalletBalance).toLocaleString()}</div></div>
          <div><div class="label">Existing Active Loans</div><div class="value">${existingActiveLoans.length}</div></div>
          <div><div class="label">Outstanding Balance</div><div class="value text-red">UGX ${totalOutstanding.toLocaleString()}</div></div>
          <div><div class="label">Past Loans Completed</div><div class="value text-green">${paidOffLoans.length}</div></div>
          <div><div class="label">Current Monthly Obligations</div><div class="value">UGX ${totalMonthlyObligations.toLocaleString()}</div></div>
        </div>
        <div class="affordability">
          <strong>📊 Affordability Analysis</strong>
          <div class="grid grid-3" style="margin-top:6px;">
            <div><div class="label">Total Monthly After Approval</div><div class="value">UGX ${totalMonthlyAfterApproval.toLocaleString()}</div></div>
            <div><div class="label">Salary Remaining</div><div class="value ${(salary - totalMonthlyAfterApproval) < 0 ? 'text-red' : 'text-green'}">UGX ${(salary - totalMonthlyAfterApproval).toLocaleString()}</div></div>
            <div><div class="label">Debt-to-Income Ratio</div><div class="value ${Number(debtToIncomeRatio) > 50 ? 'text-red' : Number(debtToIncomeRatio) > 30 ? 'text-orange' : 'text-green'}">${debtToIncomeRatio}%</div></div>
          </div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">🛡️ Guarantor Information</div>
        <div class="grid grid-3">
          <div><div class="label">Name</div><div class="value">${escapeHtml(loan.guarantor_name || '—')}</div></div>
          <div><div class="label">Position</div><div class="value">${escapeHtml(guarantorDetails?.position || '—')}</div></div>
          <div><div class="label">Salary</div><div class="value">UGX ${(guarantorDetails?.salary || 0).toLocaleString()}</div></div>
          <div><div class="label">Guarantee Status</div><div class="value">${escapeHtml(loan.guarantor_approved ? '✅ Approved' : loan.guarantor_declined ? '❌ Declined' : '⏳ Pending')}</div></div>
          <div><div class="label">Own Active Loans</div><div class="value">${guarantorLoans.filter((l: any) => l.employee_email === loan.guarantor_email).length}</div></div>
          <div><div class="label">Guaranteeing Others</div><div class="value">${guarantorLoans.filter((l: any) => l.guarantor_email === loan.guarantor_email && l.id !== loan.id).length}</div></div>
        </div>
        ${loan.guarantor2_name ? `
        <div class="grid grid-3" style="margin-top:10px;padding-top:10px;border-top:1px dashed #ccc">
          <div><div class="label">Second Guarantor</div><div class="value">${escapeHtml(loan.guarantor2_name)}</div></div>
          <div><div class="label">Position</div><div class="value">${escapeHtml(guarantor2Details?.position || '—')}</div></div>
          <div><div class="label">Salary</div><div class="value">UGX ${(guarantor2Details?.salary || 0).toLocaleString()}</div></div>
          <div><div class="label">Guarantee Status</div><div class="value">${escapeHtml(loan.guarantor2_approved ? '✅ Approved' : loan.guarantor2_declined ? '❌ Declined' : '⏳ Pending')}</div></div>
        </div>` : ''}
        <div class="recovery-note">
          <strong>🔄 Recovery Plan:</strong> ${isWeekly ? 'Weekly' : 'Monthly'} installments of UGX ${installmentAmount.toLocaleString()} (${numInstallments} ${isWeekly ? 'weeks' : 'months'}). 
          Default recovery order: Borrower wallet → Salary → then the two guarantors share any shortfall equally (50/50): First guarantor (${escapeHtml(loan.guarantor_name)})${loan.guarantor2_name ? ` and Second guarantor (${escapeHtml(loan.guarantor2_name)})` : ''}. If one guarantor cannot cover their half, the other covers the remainder so the installment is recovered in full.
        </div>
      </div>

      <div class="section">
        <div class="section-title">📅 Repayment Schedule (Flat Interest)</div>
        <table>
          <thead><tr><th>#</th><th>Due Date</th><th class="amount">Interest</th><th class="amount">Principal</th><th class="amount">Installment</th><th class="amount">Balance</th></tr></thead>
          <tbody>${scheduleRows}</tbody>
        </table>
      </div>

      ${borrowerLedger.length > 0 ? `
      <div class="section">
        <div class="section-title">💰 Recent Wallet Activity</div>
        <table>
          <thead><tr><th>Type</th><th>Date</th><th class="amount">Amount (UGX)</th></tr></thead>
          <tbody>${walletRows}</tbody>
        </table>
      </div>` : ''}

      <div class="penalty-note">
        <strong>⚠ Late Payment Policy:</strong> 20% penalty per week overdue, max 2 weeks (40%). Missed installments block new loan requests. Recovery: Wallet → Salary → Guarantors (shared equally between them).
      </div>

      <div class="signatures">
        <div><div class="sig-line"></div><strong>Reviewed By</strong><br/>Administrator</div>
        <div><div class="sig-line"></div><strong>Approved By</strong><br/>Finance Manager</div>
        <div><div class="sig-line"></div><strong>Borrower</strong><br/>${escapeHtml(loan.employee_name)}</div>
        <div><div class="sig-line"></div><strong>First Guarantor</strong><br/>${escapeHtml(loan.guarantor_name || '—')}</div>
        ${loan.guarantor2_name ? `<div><div class="sig-line"></div><strong>Second Guarantor</strong><br/>${escapeHtml(loan.guarantor2_name)}</div>` : ''}
      </div>

      <div class="footer">
        This is a system-generated loan review report. Interest is calculated as flat rate on the full principal. Subject to company lending policy.<br/>
        GREAT AGRO COFFEE — A Member of YEDA Coffee Company Limited — P.O Box 431420, Kasese, Uganda — Loan Management System — ${new Date().getFullYear()}
      </div>
    </body></html>`);
    win.document.close();
    win.print();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] p-0">
        <DialogHeader className="p-6 pb-2">
          <DialogTitle className="text-xl flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Loan Application Review
            </span>
            <Button variant="outline" size="sm" onClick={handlePrint} className="no-print">
              <Printer className="h-4 w-4 mr-1" /> Print
            </Button>
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="max-h-[75vh] px-6 pb-6">
          {loading ? (
            <div className="text-center py-12 text-muted-foreground">Loading review data...</div>
          ) : (
            <div className="space-y-4">
              {/* Risk Alerts */}
              {riskFlags.length > 0 && (
                <Card className="border-destructive/30 bg-destructive/5">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <AlertTriangle className="h-4 w-4 text-destructive" />
                      <span className="font-semibold text-sm text-destructive">Risk Indicators</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {riskFlags.map((flag, i) => (
                        <Badge key={i} variant={flag.severity === 'high' ? 'destructive' : 'outline'} className="text-xs">
                          {flag.label}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* System Evaluation Report */}
              {!evaluation && !loading && (
                <Card className="border-dashed border-amber-400 bg-amber-50 dark:bg-amber-950/20">
                  <CardContent className="p-4 flex items-center gap-2 text-sm">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <span>No AI evaluation report is on file for this borrower. Approve with extra care.</span>
                  </CardContent>
                </Card>
              )}
              {evaluation && (
                <Card className="border-primary/30 bg-primary/5">
                  <CardHeader className="pb-2 p-4">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Brain className="h-4 w-4 text-primary" /> System Evaluation Report
                      <Badge
                        className={`ml-2 text-xs uppercase ${
                          evaluation.decision === 'approve' ? 'bg-green-600' :
                          evaluation.decision === 'deny' ? 'bg-destructive' : 'bg-orange-500'
                        }`}
                      >
                        {evaluation.decision || 'pending'}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-0 space-y-3">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs">Risk Score</p>
                        <p className="font-bold">{evaluation.risk_score ?? '—'} / 100</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Recommended Amount</p>
                        <p className="font-bold">UGX {(evaluation.recommended_amount || 0).toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Max Limit</p>
                        <p className="font-bold">UGX {(evaluation.max_limit || 0).toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Recommended Type</p>
                        <p className="font-medium capitalize">{evaluation.recommended_loan_type || '—'}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Recommended Duration</p>
                        <p className="font-medium">{evaluation.recommended_duration_months || '—'} month(s)</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Evaluated On</p>
                        <p className="font-medium">{evaluation.created_at ? new Date(evaluation.created_at).toLocaleDateString('en-GB') : '—'}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Valid Until</p>
                        <p className="font-medium">{evaluation.valid_until ? new Date(evaluation.valid_until).toLocaleDateString('en-GB') : '—'}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Fee</p>
                        <p className="font-medium">UGX {(evaluation.fee_amount || 0).toLocaleString()} {evaluation.fee_charged ? '(charged)' : ''}</p>
                      </div>
                    </div>

                    {evaluation.factors && Object.keys(evaluation.factors).length > 0 && (
                      <div>
                        <p className="text-xs font-semibold mb-1">Decision Factors</p>
                        <div className="bg-background rounded p-2 text-xs space-y-1 border">
                          {Object.entries(evaluation.factors).map(([k, v]) => (
                            <div key={k} className="flex justify-between gap-2 border-b last:border-0 py-0.5">
                              <span className="capitalize text-muted-foreground">{k.replace(/_/g, ' ')}</span>
                              <span className="font-medium text-right">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {evaluation.history_summary && Object.keys(evaluation.history_summary).length > 0 && (
                      <div>
                        <p className="text-xs font-semibold mb-1">History & Behaviour Summary</p>
                        <div className="bg-background rounded p-2 text-xs space-y-1 border">
                          {Object.entries(evaluation.history_summary).map(([k, v]) => (
                            <div key={k} className="flex justify-between gap-2 border-b last:border-0 py-0.5">
                              <span className="capitalize text-muted-foreground">{k.replace(/_/g, ' ')}</span>
                              <span className="font-medium text-right">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Loan Summary */}
              <Card>
                <CardHeader className="pb-2 p-4">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Banknote className="h-4 w-4" /> Loan Request Details
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                    <div>
                      <p className="text-muted-foreground text-xs">Loan Type</p>
                      <p className="font-bold">{loan.loan_type === 'business' ? 'Business' : loan.loan_type === 'long_term' ? 'Long-Term' : 'Quick'} Loan</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Principal Amount</p>
                      <p className="font-bold">UGX {loan.loan_amount?.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Interest Rate</p>
                      <p className="font-bold">{isWeekly ? `${(loan.daily_interest_rate || 0).toFixed(2)}%/day` : `${loan.interest_rate}%/month`}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Total Interest</p>
                      <p className="font-bold">UGX {(loan.total_repayable - loan.loan_amount)?.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Total Repayable</p>
                      <p className="font-bold">UGX {loan.total_repayable?.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">{isWeekly ? 'Weekly' : isBullet ? 'Bullet' : 'Monthly'} Installment</p>
                      <p className="font-bold">UGX {installmentAmount?.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Duration</p>
                      <p className="font-bold">{loan.duration_months} month(s) / {numInstallments} {isWeekly ? 'weeks' : isBullet ? 'payment' : 'months'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Repayment Frequency</p>
                      <p className="font-bold capitalize">{loan.repayment_frequency || 'weekly'}</p>
                    </div>
                  </div>
                  {loan.purpose && (
                    <div className="mt-3 p-2 bg-muted/50 rounded text-sm">
                      <p className="text-muted-foreground text-xs mb-1">Purpose</p>
                      <p className="font-medium">{loan.purpose}</p>
                    </div>
                  )}
                  <div className="mt-3 p-2 bg-muted/50 rounded text-sm">
                    <p className="text-muted-foreground text-xs mb-1">Application Date</p>
                    <p className="font-medium">{new Date(loan.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                  </div>
                </CardContent>
              </Card>

              {/* Borrower Profile */}
              <Card>
                <CardHeader className="pb-2 p-4">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <User className="h-4 w-4" /> Borrower Profile
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                    <div>
                      <p className="text-muted-foreground text-xs">Full Name</p>
                      <p className="font-medium">{loan.employee_name}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Employee ID</p>
                      <p className="font-medium">{borrowerDetails?.employee_id || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Email</p>
                      <p className="font-medium text-xs">{loan.employee_email}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Phone</p>
                      <p className="font-medium">{borrowerDetails?.phone || loan.employee_phone || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Position</p>
                      <p className="font-medium">{borrowerDetails?.position || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Department</p>
                      <p className="font-medium">{borrowerDetails?.department || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Role</p>
                      <p className="font-medium">{borrowerDetails?.role || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Status</p>
                      <Badge variant={borrowerDetails?.status === 'Active' ? 'default' : 'destructive'} className="text-xs">{borrowerDetails?.status || '-'}</Badge>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Join Date</p>
                      <p className="font-medium">{borrowerDetails?.join_date ? new Date(borrowerDetails.join_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Employment Tenure</p>
                      <p className="font-medium">{tenureMonths} months</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Monthly Salary</p>
                      <p className="font-bold">UGX {salary.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Wallet Balance</p>
                      <p className={`font-bold ${borrowerWalletBalance < 0 ? 'text-destructive' : ''}`}>
                        {borrowerWalletBalance < 0 ? '-' : ''}UGX {Math.abs(borrowerWalletBalance).toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Address</p>
                      <p className="font-medium">{borrowerDetails?.address || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Emergency Contact</p>
                      <p className="font-medium">{borrowerDetails?.emergency_contact || '-'}</p>
                    </div>
                  </div>

                  <Separator className="my-3" />

                  {/* Loan Limit Info */}
                  <div className="bg-muted/50 rounded-lg p-3 mb-3">
                    <p className="text-xs font-semibold mb-2">📊 Loan Eligibility</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs">Max Loan Limit (5x Salary)</p>
                        <p className="font-bold">UGX {loanLimit.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Total Outstanding</p>
                        <p className="font-bold text-destructive">UGX {totalOutstanding.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Available Limit</p>
                        <p className={`font-bold ${availableLoanLimit < loan.loan_amount ? 'text-destructive' : ''}`}>UGX {availableLoanLimit.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">This Loan vs Limit</p>
                        <p className={`font-bold ${loan.loan_amount > availableLoanLimit ? 'text-destructive' : ''}`}>
                          {loan.loan_amount > availableLoanLimit ? '⚠ EXCEEDS LIMIT' : '✅ Within Limit'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                    <div>
                      <p className="text-muted-foreground text-xs">Existing Active Loans</p>
                      <p className="font-bold">{existingActiveLoans.length}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Outstanding Balance</p>
                      <p className="font-bold text-destructive">UGX {totalOutstanding.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Current Monthly Obligations</p>
                      <p className="font-bold">UGX {totalMonthlyObligations.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Past Loans Completed</p>
                      <p className="font-bold text-green-600">{paidOffLoans.length}</p>
                    </div>
                  </div>

                  <Separator className="my-3" />

                  {/* Affordability Analysis */}
                  <div className="bg-muted/50 rounded-lg p-3">
                    <p className="text-xs font-semibold mb-2 flex items-center gap-1">
                      <TrendingUp className="h-3 w-3" /> Affordability Analysis
                    </p>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs">Total Monthly After Approval</p>
                        <p className="font-bold">UGX {totalMonthlyAfterApproval.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Salary Remaining</p>
                        <p className={`font-bold ${(salary - totalMonthlyAfterApproval) < 0 ? 'text-destructive' : 'text-green-600'}`}>
                          UGX {(salary - totalMonthlyAfterApproval).toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Debt-to-Income Ratio</p>
                        <p className={`font-bold ${Number(debtToIncomeRatio) > 50 ? 'text-destructive' : Number(debtToIncomeRatio) > 30 ? 'text-orange-600' : 'text-green-600'}`}>
                          {debtToIncomeRatio}%
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Guarantor Full Profile */}
              <Card>
                <CardHeader className="pb-2 p-4">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Shield className="h-4 w-4" /> Guarantor Profile
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                    <div>
                      <p className="text-muted-foreground text-xs">Full Name</p>
                      <p className="font-medium">{loan.guarantor_name || '-'}</p>
                    </div>
                    {loan.guarantor2_name && (
                      <div>
                        <p className="text-muted-foreground text-xs">Second Guarantor</p>
                        <p className="font-medium">
                          {loan.guarantor2_name}{' '}
                          <span className={loan.guarantor2_approved ? 'text-emerald-600 text-xs' : 'text-amber-600 text-xs'}>
                            ({loan.guarantor2_approved ? 'approved' : 'pending'})
                          </span>
                        </p>
                      </div>
                    )}
                    <div>
                      <p className="text-muted-foreground text-xs">Employee ID</p>
                      <p className="font-medium">{guarantorDetails?.employee_id || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Email</p>
                      <p className="font-medium text-xs">{loan.guarantor_email || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Phone</p>
                      <p className="font-medium">{guarantorDetails?.phone || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Position</p>
                      <p className="font-medium">{guarantorDetails?.position || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Department</p>
                      <p className="font-medium">{guarantorDetails?.department || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Role</p>
                      <p className="font-medium">{guarantorDetails?.role || '-'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Status</p>
                      <Badge variant={guarantorDetails?.status === 'Active' ? 'default' : 'destructive'} className="text-xs">{guarantorDetails?.status || '-'}</Badge>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Tenure</p>
                      <p className="font-medium">{guarantorTenureMonths} months</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Monthly Salary</p>
                      <p className="font-bold">UGX {(guarantorDetails?.salary || 0).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Wallet Balance</p>
                      <p className={`font-bold ${guarantorWalletBalance < 0 ? 'text-destructive' : ''}`}>
                        {guarantorWalletBalance < 0 ? '-' : ''}UGX {Math.abs(guarantorWalletBalance).toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Guarantee Status</p>
                      {loan.guarantor_approved ? (
                        <Badge className="text-xs bg-green-600">Approved</Badge>
                      ) : loan.guarantor_declined ? (
                        <Badge variant="destructive" className="text-xs">Declined</Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs">Pending</Badge>
                      )}
                    </div>
                  </div>

                  <Separator className="my-3" />

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                    <div>
                      <p className="text-muted-foreground text-xs">Own Active Loans</p>
                      <p className="font-bold">{guarantorLoans.filter(l => l.employee_email === loan.guarantor_email).length}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Guaranteeing Others</p>
                      <p className="font-bold">{guarantorLoans.filter(l => l.guarantor_email === loan.guarantor_email && l.id !== loan.id).length}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Guarantor Salary Coverage</p>
                      <p className={`font-bold ${(guarantorDetails?.salary || 0) < loan.loan_amount ? 'text-destructive' : ''}`}>
                        {(guarantorDetails?.salary || 0) >= loan.loan_amount ? '✅ Covers loan' : '⚠ Below loan amount'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 p-2 bg-muted/50 rounded text-xs text-muted-foreground">
                    <strong>Recovery Plan:</strong> {isWeekly ? 'Weekly' : isBullet ? 'Bullet' : 'Monthly'} installments of UGX {installmentAmount.toLocaleString()} ({numInstallments} {isWeekly ? 'weeks' : isBullet ? 'payment' : 'months'}). 
                    Default recovery order: Borrower wallet → Salary → then the two guarantors share any shortfall equally (50/50): First guarantor ({loan.guarantor_name}){loan.guarantor2_name ? ` and Second guarantor (${loan.guarantor2_name})` : ''}. If one cannot cover their half, the other covers the remainder.
                  </div>
                </CardContent>
              </Card>

              {/* Repayment Schedule */}
              <Card>
                <CardHeader className="pb-2 p-4">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Calendar className="h-4 w-4" /> Repayment Schedule
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="border rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/50">
                        <tr>
                          <th className="text-left p-2 text-xs font-medium">#</th>
                          <th className="text-left p-2 text-xs font-medium">Due Date</th>
                          <th className="text-right p-2 text-xs font-medium">Interest</th>
                          <th className="text-right p-2 text-xs font-medium">Principal</th>
                          <th className="text-right p-2 text-xs font-medium">Installment</th>
                          <th className="text-right p-2 text-xs font-medium">Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {repaymentSchedule.map((r: any) => (
                          <tr key={r.installment} className="border-t">
                            <td className="p-2 text-xs">{r.installment}</td>
                            <td className="p-2 text-xs font-medium">{r.dueDate}</td>
                            <td className="p-2 text-xs text-right text-muted-foreground">{r.interest != null ? `UGX ${r.interest.toLocaleString()}` : '—'}</td>
                            <td className="p-2 text-xs text-right">{r.principal != null ? `UGX ${r.principal.toLocaleString()}` : '—'}</td>
                            <td className="p-2 text-xs text-right font-medium">UGX {r.amount.toLocaleString()}</td>
                            <td className="p-2 text-xs text-right">{r.balance != null ? `UGX ${r.balance.toLocaleString()}` : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              {/* Recent Wallet Activity */}
              {borrowerLedger.length > 0 && (
                <Card>
                  <CardHeader className="pb-2 p-4">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Wallet className="h-4 w-4" /> Recent Wallet Activity
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <div className="space-y-1">
                      {borrowerLedger.slice(0, 8).map((entry: any) => (
                        <div key={entry.id} className="flex justify-between items-center text-xs py-1 border-b last:border-0">
                          <div>
                            <span className="font-medium">{entry.entry_type?.replace(/_/g, ' ')}</span>
                            <span className="text-muted-foreground ml-2">
                              {new Date(entry.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <span className={entry.amount >= 0 ? 'text-green-600 font-medium' : 'text-destructive font-medium'}>
                            {entry.amount >= 0 ? '+' : ''}UGX {entry.amount?.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              <Separator />

              {loan.status === 'revision_pending_signature' && (
                <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm space-y-2">
                  <p className="font-semibold flex items-center gap-2"><Calendar className="h-4 w-4 text-primary" /> Revised terms sent to the applicant</p>
                  <p className="text-xs text-muted-foreground">
                    UGX {Number(loan.revision_amount || 0).toLocaleString()} over {loan.revision_duration_months} month(s) —
                    total repayable UGX {Number(loan.revision_total_repayable || 0).toLocaleString()}.
                    Final approval unlocks once {loan.employee_name} signs the revised agreement (in the app or on the printed form).
                  </p>
                  {onRecordPaperSignature && (
                    <div className="flex gap-2 flex-wrap">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onRecordPaperSignature(loan.id)}
                        disabled={submitting}
                      >
                        <CheckCircle className="mr-2 h-4 w-4" />
                        {loan.employee_name} signed the printed form — record it
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Decision Section */}
              {loan.status === 'pending_admin' && (
                <div className="space-y-4">
                  {loan.revision_signed_at && (
                    <div className="rounded-lg border border-green-500/40 bg-green-500/10 p-3 text-sm">
                      <p className="font-semibold text-green-700 dark:text-green-400 flex items-center gap-2">
                        <CheckCircle className="h-4 w-4" /> Revised terms signed by the applicant
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Signed as "{loan.revision_signature}" on {new Date(loan.revision_signed_at).toLocaleString()}.
                        The figures shown above are the revised terms.
                      </p>
                    </div>
                  )}
                  {loan.revision_declined_reason && !loan.revision_signed_at && (
                    <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                      <p className="font-semibold text-destructive flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4" /> Applicant declined the revised terms
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">{loan.revision_declined_reason}</p>
                    </div>
                  )}
                  {!showCounterOffer && !showRevise ? (
                    <>
                      <Label className="text-sm font-semibold">Rejection Reason (if declining)</Label>
                      <Textarea
                        placeholder="Provide reason for rejection..."
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        className="text-sm"
                      />
                      <div className="flex gap-2 flex-wrap">
                        <Button
                          className="flex-1"
                          onClick={() => onApprove(loan.id)}
                          disabled={submitting}
                        >
                          <CheckCircle className="mr-2 h-4 w-4" />
                          Approve & Disburse
                        </Button>
                        {onReviseTerms && (
                          <Button
                            variant="outline"
                            className="flex-1"
                            onClick={() => {
                              setShowRevise(true);
                              setRevAmount(String(loan.loan_amount ?? ''));
                              setRevMonths(String(loan.duration_months ?? ''));
                              setRevFreq((loan.repayment_frequency || 'monthly') as RepaymentFrequency);
                              setRevNote('');
                            }}
                            disabled={submitting}
                          >
                            <Calendar className="mr-2 h-4 w-4" />
                            Adjust Terms
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          className="flex-1"
                          onClick={() => {
                            setShowCounterOffer(true);
                            setCounterOfferAmount('');
                            setCounterOfferComments('');
                          }}
                          disabled={submitting}
                        >
                          <HandCoins className="mr-2 h-4 w-4" />
                          Counter Offer
                        </Button>
                        <Button
                          variant="destructive"
                          className="flex-1"
                          onClick={() => onReject(loan.id, rejectionReason || 'Admin declined')}
                          disabled={submitting}
                        >
                          <XCircle className="mr-2 h-4 w-4" />
                          Reject
                        </Button>
                      </div>
                    </>
                  ) : showRevise ? (
                    <Card className="border-primary/30">
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <Label className="text-sm font-semibold flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-primary" /> Adjust Loan Terms
                          </Label>
                          <Button variant="ghost" size="sm" onClick={() => setShowRevise(false)}>Cancel</Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Change the amount, duration or repayment plan. Interest and installments are recalculated
                          automatically. The applicant must sign the revised agreement before you can fully approve.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <Label className="text-xs">Amount (UGX)</Label>
                            <Input type="number" value={revAmount} onChange={(e) => setRevAmount(e.target.value)} className="mt-1" />
                          </div>
                          <div>
                            <Label className="text-xs">Duration (months, max {loanTypeCfg.maxMonths ?? 12})</Label>
                            <Input type="number" value={revMonths} onChange={(e) => setRevMonths(e.target.value)} className="mt-1" />
                          </div>
                          <div>
                            <Label className="text-xs">Repayment</Label>
                            <select
                              value={revFreq}
                              onChange={(e) => setRevFreq(e.target.value as RepaymentFrequency)}
                              className="mt-1 w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                            >
                              {loanTypeCfg.frequencies.map(f => (
                                <option key={f} value={f}>{f === 'bullet' ? 'Bullet (one payment)' : f === 'weekly' ? 'Weekly' : 'Monthly'}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-sm">
                          <div className="rounded-lg border p-3">
                            <p className="text-xs text-muted-foreground mb-1">Current terms</p>
                            <p>Amount: UGX {Number(loan.loan_amount || 0).toLocaleString()}</p>
                            <p>Duration: {loan.duration_months} month(s)</p>
                            <p>Interest: UGX {Number((loan.total_repayable || 0) - (loan.loan_amount || 0)).toLocaleString()}</p>
                            <p>Total repayable: UGX {Number(loan.total_repayable || 0).toLocaleString()}</p>
                            <p>Installment: UGX {Number(installmentAmount || 0).toLocaleString()} × {numInstallments}</p>
                          </div>
                          <div className="rounded-lg border border-primary/40 bg-primary/5 p-3">
                            <p className="text-xs text-primary mb-1 font-semibold">Revised terms</p>
                            <p>Amount: UGX {revisedTerms.principal.toLocaleString()}</p>
                            <p>Duration: {revisedTerms.months} month(s)</p>
                            <p>Interest ({revisedTerms.monthlyRate}%/mo, cap {revisedTerms.maxRate}%): UGX {revisedTerms.interest.toLocaleString()}</p>
                            <p className="font-semibold">Total repayable: UGX {revisedTerms.totalRepayable.toLocaleString()}</p>
                            <p>Installment: UGX {revisedTerms.installment.toLocaleString()} × {revisedTerms.numInstallments}</p>
                          </div>
                        </div>

                        <div>
                          <Label className="text-xs">Reason for the change (shown to the applicant)</Label>
                          <Textarea
                            value={revNote}
                            onChange={(e) => setRevNote(e.target.value)}
                            placeholder="e.g. Duration extended to 4 months to keep installments affordable"
                            rows={2}
                            className="mt-1 text-sm"
                          />
                        </div>

                        {!revisionChanged && (
                          <p className="text-xs text-muted-foreground">Change at least one figure to send a revision.</p>
                        )}

                        <Button
                          className="w-full"
                          disabled={submitting || !revisionValid}
                          onClick={() => {
                            if (!onReviseTerms || !revisionValid) return;
                            onReviseTerms(loan.id, {
                              amount: revisedTerms.principal,
                              months: revisedTerms.months,
                              frequency: revisedTerms.frequency,
                              totalRepayable: revisedTerms.totalRepayable,
                              installment: revisedTerms.installment,
                              numInstallments: revisedTerms.numInstallments,
                              note: revNote.trim(),
                            });
                            setShowRevise(false);
                          }}
                        >
                          <CheckCircle className="mr-2 h-4 w-4" />
                          Send to applicant for signing
                        </Button>
                      </CardContent>
                    </Card>
                  ) : (

                    <Card className="border-primary/30">
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <Label className="text-sm font-semibold flex items-center gap-2">
                            <HandCoins className="h-4 w-4 text-primary" /> Make a Counter Offer
                          </Label>
                          <Button variant="ghost" size="sm" onClick={() => setShowCounterOffer(false)}>Cancel</Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Original request: UGX {loan.loan_amount?.toLocaleString()}. Suggest a lower amount you can approve.
                        </p>
                        <div>
                          <Label className="text-xs">Offer Amount (UGX)</Label>
                          <Input
                            type="number"
                            value={counterOfferAmount}
                            onChange={(e) => setCounterOfferAmount(e.target.value)}
                            placeholder="e.g. 300000"
                            className="mt-1"
                          />
                          {parseFloat(counterOfferAmount) >= loan.loan_amount && (
                            <p className="text-xs text-destructive mt-1">Offer must be less than the requested amount</p>
                          )}
                        </div>
                        <div>
                          <Label className="text-xs">Comments / Reason</Label>
                          <Textarea
                            value={counterOfferComments}
                            onChange={(e) => setCounterOfferComments(e.target.value)}
                            placeholder="Explain why this amount is being offered..."
                            rows={2}
                            className="mt-1 text-sm"
                          />
                        </div>
                        <Button
                          className="w-full"
                          onClick={() => {
                            const amt = parseFloat(counterOfferAmount);
                            if (amt > 0 && amt < loan.loan_amount && onCounterOffer) {
                              onCounterOffer(loan.id, amt, counterOfferComments);
                              setShowCounterOffer(false);
                            }
                          }}
                          disabled={submitting || !counterOfferAmount || parseFloat(counterOfferAmount) >= loan.loan_amount || parseFloat(counterOfferAmount) <= 0}
                        >
                          <HandCoins className="mr-2 h-4 w-4" />
                          Send Offer of UGX {(parseFloat(counterOfferAmount) || 0).toLocaleString()}
                        </Button>
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};

export default LoanReviewModal;
