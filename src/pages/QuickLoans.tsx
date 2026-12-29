import { depositPromptOutcome, PROMPT_UNKNOWN_WORDS } from '@/lib/depositPromptOutcome';
import { finishOnPhone } from '@/lib/phoneHandoff';
import { evaluationGuarantorEmails } from '@/lib/loanRequest';
import { escapeHtml, escapeStrings } from "@/lib/escapeHtml";
import { riskCoverFee, riskCoverRate } from '@/lib/loanRiskCover';
import { assessTopUp } from '@/lib/loanTopUpRules';
import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSalaryAdvanceApprovals } from '@/hooks/useSalaryAdvanceApprovals';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Banknote, Clock, Shield, Users, AlertTriangle, CheckCircle, XCircle, CreditCard, Download, Printer, Phone, Loader2, FileText, Eye, ShieldOff, Wallet, HandCoins, ArrowUpCircle, Edit, Scale, FileSignature } from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import AdminLoanTracker from '@/components/loans/AdminLoanTracker';
import AdminLoanQueue from '@/components/loans/AdminLoanQueue';
import { loanApprovalBlock, LOAN_REVIEW_STATUSES } from '@/lib/loanApprovalRules';
import { lookupLoanLimit } from '@/lib/loanLimitLookup';
import LoanAppealsPage from '@/pages/admin/LoanAppeals';
import { Textarea } from '@/components/ui/textarea';
import LoanAdvertDialog from '@/components/loans/LoanAdvertDialog';
import LoanReviewModal from '@/components/loans/LoanReviewModal';
import LoanDetailsDialog from '@/components/loans/LoanDetailsDialog';
import LoanApprovalTracker from '@/components/loans/LoanApprovalTracker';

import LoanRepaymentSlip from '@/components/loans/LoanRepaymentSlip';
import { generateLoanAgreementPdf } from '@/utils/loanAgreementPdf';
import LoanAppealDialog from '@/components/loans/LoanAppealDialog';
import LoanTermsDialog, { LOAN_TERMS_VERSION, type LoanTermsApplication } from '@/components/loans/LoanTermsDialog';
import { printLoanRevisionAgreement } from '@/utils/loanRevisionAgreement';

// Loan types, rates and shared maths live in src/lib/loanMath.ts
import {
  LOAN_TYPE_CONFIG,
  getGuarantorsRequired,
  getDailyRate,
  getLoanSchedule,
  getCappedInterest,
  computeLoanTerms,
  type LoanType,
  type RepaymentFrequency,
} from '@/lib/loanMath';


const getFirstRepaymentDate = (startDateInput: Date | string, frequency: RepaymentFrequency) => {
  const startDate = new Date(startDateInput);
  const dueDate = new Date(startDate);

  if (frequency === 'weekly') {
    dueDate.setDate(dueDate.getDate() + 7);
  } else {
    dueDate.setMonth(dueDate.getMonth() + 1);
  }

  return dueDate;
};

// Processing fees and insurance removed

const QuickLoans = ({ approvalDesk = false }: { approvalDesk?: boolean }) => {
  const { employee, isAdmin } = useAuth();
  const { toast } = useToast();
  const { createAdvanceApprovalRequest, loading: advanceSubmitting } = useSalaryAdvanceApprovals();
  const [showAdvanceDialog, setShowAdvanceDialog] = useState(false);
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [advanceReason, setAdvanceReason] = useState('');
  // Active salary advance (block re-request and enable repayment)
  const [myActiveAdvance, setMyActiveAdvance] = useState<any | null>(null);
  const [pendingAdvanceRequest, setPendingAdvanceRequest] = useState<any | null>(null);
  const [showAdvanceRepayDialog, setShowAdvanceRepayDialog] = useState(false);
  const [advanceRepayAmount, setAdvanceRepayAmount] = useState('');
  const [advanceRepayLoading, setAdvanceRepayLoading] = useState(false);
  const [showAdvanceOdConfirm, setShowAdvanceOdConfirm] = useState(false);
  const [advanceOdConfirmed, setAdvanceOdConfirmed] = useState(false);
  const [loans, setLoans] = useState<any[]>([]);
  const [loanReadError, setLoanReadError] = useState<string | null>(null);
  const [myLoans, setMyLoans] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [walletBalances, setWalletBalances] = useState<Record<string, number>>({});
  const [myWalletBalance, setMyWalletBalance] = useState(0);
  const [showAppealDialog, setShowAppealDialog] = useState(false);
  const [allAiLimits, setAllAiLimits] = useState<Record<string, any>>({});
  const [aiLimitErrors, setAiLimitErrors] = useState<Record<string, string>>({});
  const [allAiLimitsLoading, setAllAiLimitsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showRequestDialog, setShowRequestDialog] = useState(false);
  const [showTermsDialog, setShowTermsDialog] = useState(false);
  const [signTermsLoan, setSignTermsLoan] = useState<any>(null);
  const [termsApplication, setTermsApplication] = useState<LoanTermsApplication | null>(null);
  const [showEarlyPayDialog, setShowEarlyPayDialog] = useState(false);
  const [selectedLoanForPayment, setSelectedLoanForPayment] = useState<any>(null);
  const [earlyPayAmount, setEarlyPayAmount] = useState('');
  const [earlyPayMethod, setEarlyPayMethod] = useState('');
  const [earlyPayNotes, setEarlyPayNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [guarantorCode, setGuarantorCode] = useState('');
  const [pendingGuarantorLoan, setPendingGuarantorLoan] = useState<any>(null);
  const [guaranteedLoans, setGuaranteedLoans] = useState<any[]>([]);
  const [reviewLoan, setReviewLoan] = useState<any>(null);
  const [detailsLoan, setDetailsLoan] = useState<any>(null);
  const [trackLoan, setTrackLoan] = useState<any>(null);

  const [showRepaymentSlip, setShowRepaymentSlip] = useState(false);
  const [repaymentSlipData, setRepaymentSlipData] = useState<any>(null);
  const [showMomoRepayDialog, setShowMomoRepayDialog] = useState(false);
  const [momoRepayLoan, setMomoRepayLoan] = useState<any>(null);
  const [momoRepayAmount, setMomoRepayAmount] = useState('');
  const [momoRepayPhone, setMomoRepayPhone] = useState('');
  const [momoRepayLoading, setMomoRepayLoading] = useState(false);
  const [momoRepayStatus, setMomoRepayStatus] = useState<'idle' | 'processing' | 'success' | 'failed'>('idle');
  const [showWalletRepayDialog, setShowWalletRepayDialog] = useState(false);
  const [walletRepayLoan, setWalletRepayLoan] = useState<any>(null);
  const [walletRepayAmount, setWalletRepayAmount] = useState('');
  const [walletRepayLoading, setWalletRepayLoading] = useState(false);
  const [showOdConfirm, setShowOdConfirm] = useState(false);
  const [odConfirmed, setOdConfirmed] = useState(false);
  const [showChangeGuarantorDialog, setShowChangeGuarantorDialog] = useState(false);
  const [changeGuarantorLoan, setChangeGuarantorLoan] = useState<any>(null);
  const [newGuarantorId, setNewGuarantorId] = useState('');
  const [showCounterOfferDialog, setShowCounterOfferDialog] = useState(false);
  const [counterOfferLoan, setCounterOfferLoan] = useState<any>(null);
  const [showTopUpDialog, setShowTopUpDialog] = useState(false);
  const [topUpLoan, setTopUpLoan] = useState<any>(null);
  const [topUpAmount, setTopUpAmount] = useState('');
  const [topUpGuarantorId, setTopUpGuarantorId] = useState('');
  const [topUpDuration, setTopUpDuration] = useState('');
  const [topUpType, setTopUpType] = useState<LoanType>('quick');
  const [topUpFrequency, setTopUpFrequency] = useState<RepaymentFrequency>('weekly');
  const [showModifyDialog, setShowModifyDialog] = useState(false);
  const [modifyLoan, setModifyLoan] = useState<any>(null);
  const [modifyAmount, setModifyAmount] = useState('');
  const [modifyDuration, setModifyDuration] = useState('');
  const [modifyType, setModifyType] = useState<LoanType>('quick');
  const [modifyFrequency, setModifyFrequency] = useState<RepaymentFrequency>('weekly');
  const [modifyPurpose, setModifyPurpose] = useState('');
  const [modifyGuarantorId, setModifyGuarantorId] = useState('');

  // Form state
  const [loanAmount, setLoanAmount] = useState('');
  const [loanType, setLoanType] = useState<LoanType>('quick');
  const [repaymentFrequency, setRepaymentFrequency] = useState<RepaymentFrequency>('weekly');
  const [durationMonths, setDurationMonths] = useState('');
  const [guarantorId, setGuarantorId] = useState('');
  const [guarantor2Id, setGuarantor2Id] = useState('');
  const [loanPurpose, setLoanPurpose] = useState('');

  // Evaluation state (mandatory before submitting a loan request)
  const [evaluating, setEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<any>(null);
  const [, setShowEvaluationReport] = useState(false);

  useEffect(() => {
    fetchLoans();
    if (!approvalDesk) {
      fetchEmployees();
      checkGuarantorRequests();
      fetchGuaranteedLoans();
      fetchWalletBalances();
      fetchMyAdvance();
    }
  }, [employee, approvalDesk]);

  const fetchMyAdvance = async () => {
    if (!employee?.email) return;
    try {
      const { data: active } = await supabase
        .from('employee_salary_advances')
        .select('*')
        .eq('employee_email', employee.email)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      setMyActiveAdvance(active || null);

      const { data: pending } = await supabase
        .from('approval_requests')
        .select('id, status, amount, created_at')
        .eq('type', 'Salary Advance')
        .eq('requestedby', employee.email)
        .in('status', ['Pending Admin', 'Pending Finance', 'Pending', 'pending_admin', 'pending_finance'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      setPendingAdvanceRequest(pending || null);
    } catch (err) {
      console.error('Error fetching salary advance state:', err);
    }
  };

  const fetchLoans = async () => {
    if (!employee) return;
    setLoading(true);
    setLoanReadError(null);
    try {
      if (isAdmin() || employee?.role === 'Manager') {
        const rows: any[] = [];
        for (let offset = 0; ; offset += 500) {
          let query = supabase.from('loans').select('*').order('created_at', { ascending: false }).order('id').range(offset, offset + 499);
          if (approvalDesk) query = query.in('status', LOAN_REVIEW_STATUSES);
          const { data, error } = await query;
          if (error) throw error;
          rows.push(...(data || []));
          if (!data || data.length < 500) break;
        }
        setLoans(rows);
      }
      if (approvalDesk) return;
      const { data: mine } = await supabase.from('loans').select('*').eq('employee_email', employee.email).order('created_at', { ascending: false });
      setMyLoans(mine || []);
    } catch (err) {
      console.error('Error fetching loans:', err);
      setLoanReadError('Loan requests could not be loaded. Please refresh to retry.');
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    const { data } = await supabase.rpc('get_guarantor_candidates');
    setEmployees((data || []).map((e: any) => ({ ...e, salary: 0, auth_user_id: '' })));
  };

  const fetchWalletBalances = async () => {
    if (!employee) return;
    try {
      // Use server-side aggregation to avoid the 1000-row Supabase limit
      const { data: allBalances, error: balError } = await supabase.rpc('get_all_wallet_balances');
      if (!balError && allBalances) {
        const balances: Record<string, number> = {};
        (allBalances as any[]).forEach((entry: any) => {
          balances[entry.user_id] = Number(entry.wallet_balance) || 0;
        });
        setWalletBalances(balances);
      }

      // Set current user's wallet balance using the same RPC as the Wallet page.
      // We use available_balance (gross minus pending withdrawals) so the figure
      // shown here matches what the Wallet page displays as spendable.
      if (employee.email) {
        const { data: balanceData } = await supabase.rpc('get_user_balance_safe', { user_email: employee.email });
        const userData = balanceData?.[0];
        if (userData) {
          setMyWalletBalance(Number(userData.available_balance) || 0);
        }
      }
    } catch (err) {
      console.error('Error fetching wallet balances:', err);
    }
  };


  const fetchAllAiLimits = async () => {
    if (!employees.length) {
      console.log('⚠️ No employees loaded yet, skipping AI limits fetch');
      return;
    }
    setAllAiLimitsLoading(true);
    try {
      const results: Record<string, any> = {};
      const errors: Record<string, string> = {};
      // Fetch in parallel batches of 5
      for (let i = 0; i < employees.length; i += 5) {
        const batch = employees.slice(i, i + 5);
        const promises = batch.map(async (emp: any) => {
          const { data, error } = await lookupLoanLimit(emp, body =>
            supabase.functions.invoke('ai-loan-limit', { body })
          );
          if (error) errors[emp.id] = error.message;
          else results[emp.id] = data;
        });
        await Promise.all(promises);
      }
      setAllAiLimits(results);
      setAiLimitErrors(errors);
    } catch (err) {
      console.error('Error fetching all AI limits:', err);
    } finally {
      setAllAiLimitsLoading(false);
    }
  };

  const fetchGuaranteedLoans = async () => {
    if (!employee) return;
    const { data } = await supabase.from('loans').select('*')
      .eq('guarantor_email', employee.email)
      .order('created_at', { ascending: false });
    setGuaranteedLoans(data || []);
  };

  const handleRevokeGuarantee = async (loanId: string) => {
    if (!employee) return;
    setSubmitting(true);
    try {
      // Double-check loan is still in pending_admin status
      const { data: loan } = await supabase.from('loans').select('status, employee_name, employee_phone, employee_email, loan_amount').eq('id', loanId).single();
      if (!loan || loan.status !== 'pending_admin') {
        toast({ title: "Cannot Revoke", description: "This loan has already been processed by admin.", variant: "destructive" });
        return;
      }

      const { error } = await supabase.from('loans').update({
        guarantor_approved: false,
        guarantor_declined: true,
        status: 'guarantor_declined',
        admin_rejection_reason: `Guarantor ${employee.name} revoked their guarantee`,
      }).eq('id', loanId);
      if (error) throw error;

      // Notify borrower via SMS + email
      await supabase.functions.invoke('send-sms', {
        body: { phone: loan.employee_phone, message: `Dear ${loan.employee_name}, your guarantor ${employee.name} has revoked their guarantee for your loan. Log in to select a new guarantor for the same application. - Great Agro Coffee`, userName: loan.employee_name, messageType: 'loan_guarantor_revoked' }
      });
      await supabase.functions.invoke('send-transactional-email', {
        body: { templateName: 'loan-guarantor-revoked', recipientEmail: loan.employee_email, idempotencyKey: `guarantor-revoked-${loanId}`, templateData: { employeeName: loan.employee_name, guarantorName: employee.name, loanAmount: loan.loan_amount.toLocaleString() } }
      });

      toast({ title: "Guarantee Revoked", description: "The borrower has been notified. The loan has been cancelled." });
      fetchGuaranteedLoans();
      fetchLoans();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const checkGuarantorRequests = async () => {
    if (!employee) return;
    const { data } = await (supabase as any).from('loans').select('*')
      .eq('status', 'pending_guarantor')
      .or(`guarantor_email.eq.${employee.email},guarantor2_email.eq.${employee.email}`);
    const pending = (data || []).find((l: any) =>
      (l.guarantor_email === employee.email && !l.guarantor_approved) ||
      (l.guarantor2_email === employee.email && !l.guarantor2_approved)
    );
    if (pending) setPendingGuarantorLoan(pending);
  };

  const calculateLoanDetails = () => {
    const amount = parseFloat(loanAmount) || 0;
    const months = parseInt(durationMonths) || 0;
    const dailyRate = getDailyRate(loanType);
    const monthlyRate = LOAN_TYPE_CONFIG[loanType].monthlyRate;
    const maxRate = LOAN_TYPE_CONFIG[loanType].maxRate;
    const { totalDays, totalWeeks } = getLoanSchedule(months);
    const freq = repaymentFrequency;

    // Pure Salary Loan: fixed 15%/month flat (capped), repayment = 50% of salary per month
    if (loanType === 'pure_salary') {
      const flatInterest = amount * (monthlyRate / 100) * months;
      const total = Math.ceil(amount + flatInterest);
      const salary = Number(employee?.salary || 0);
      const installment = Math.floor(salary * 0.5);
      const numInstallments = installment > 0 ? Math.ceil(total / installment) : months;
      return { amount, months, dailyRate, monthlyRate, totalDays, totalWeeks, interest: flatInterest, total, weekly: installment, numInstallments, frequency: 'monthly' as RepaymentFrequency };
    }

    // Bullet payments attract a flat 35% interest cap; monthly uses capped rate
    const interest = freq === 'bullet'
      ? amount * 0.35
      : getCappedInterest(amount, monthlyRate, months, maxRate);
    const total = Math.ceil(amount + interest);

    // Calculate installment based on frequency
    let installment = 0;
    let numInstallments = 0;
    if (freq === 'bullet') {
      installment = total; // pay everything at once at end
      numInstallments = 1;
    } else if (freq === 'monthly') {
      numInstallments = months;
      installment = months > 0 ? Math.ceil(total / months) : 0;
    } else {
      // weekly
      numInstallments = totalWeeks;
      installment = totalWeeks > 0 ? Math.ceil(total / totalWeeks) : 0;
    }

    return { amount, months, dailyRate, monthlyRate, totalDays, totalWeeks, interest, total, weekly: installment, numInstallments, frequency: freq };
  };

  const handleRequestLoan = async (consent?: { version: string; signature: string; acceptedAt: string }) => {
    if (!employee) return;
    if (!evaluation || evaluation.decision === 'deny') {
      toast({ title: 'Evaluation required', description: 'Run the loan evaluation first. Denied applications cannot be submitted.', variant: 'destructive' });
      return;
    }
    if (new Date(evaluation.valid_until).getTime() < Date.now()) {
      toast({ title: 'Evaluation expired', description: 'Please run a new evaluation report.', variant: 'destructive' });
      return;
    }

    // Recalculate including 10k evaluation fee added to principal
    const requested = parseFloat(loanAmount) || 0;
    const months = parseInt(durationMonths) || 0;
    const cfg = LOAN_TYPE_CONFIG[loanType];
    const needsGuarantor = cfg.requiresGuarantor !== false;
    const guarantorsRequired = getGuarantorsRequired(loanType);
    if (requested <= 0 || months <= 0 || (needsGuarantor && !guarantorId) || (guarantorsRequired >= 2 && !guarantor2Id)) {
      toast({ title: "Error", description: "Please fill all fields", variant: "destructive" });
      return;
    }
    if (cfg.minAmount && requested < cfg.minAmount) {
      toast({ title: 'Amount too low', description: `${cfg.label} has a minimum of UGX ${cfg.minAmount.toLocaleString()}.`, variant: 'destructive' });
      return;
    }
    if (cfg.maxMonths && months > cfg.maxMonths) {
      toast({ title: 'Duration too long', description: `${cfg.label} is limited to ${cfg.maxMonths} months.`, variant: 'destructive' });
      return;
    }

    const FEE = 10000;
    const riskRate = riskCoverRate(evaluation.risk_score);
    const riskFee = riskCoverFee(requested, evaluation.risk_score);
    const amount = requested + FEE; // evaluation fee added to principal; risk cover is cut from the payout
    const dailyRate = getDailyRate(loanType);
    const monthlyRate = cfg.monthlyRate;
    const maxRate = cfg.maxRate;
    const { totalWeeks } = getLoanSchedule(months);
    const freq: RepaymentFrequency = loanType === 'pure_salary' ? 'monthly' : repaymentFrequency;
    const isPureSalary = loanType === 'pure_salary';
    const interest = isPureSalary
      ? amount * (monthlyRate / 100) * months
      : (freq === 'bullet' ? amount * 0.35 : getCappedInterest(amount, monthlyRate, months, maxRate));
    const total = Math.ceil(amount + interest);
    const salaryNum = Number(employee?.salary || 0);
    const halfSalary = Math.floor(salaryNum * 0.5);
    const numInstallments = isPureSalary
      ? (halfSalary > 0 ? Math.ceil(total / halfSalary) : months)
      : (freq === 'bullet' ? 1 : freq === 'monthly' ? months : totalWeeks);
    const weekly = isPureSalary ? halfSalary : (numInstallments > 0 ? Math.ceil(total / numInstallments) : 0);

    // Pure Salary Loan uses its own cap (50% × salary × months) instead of the AI evaluation max
    if (isPureSalary) {
      const salaryCap = halfSalary * months;
      if (salaryNum <= 0) {
        toast({ title: 'Salary missing', description: 'A monthly salary is required for a Pure Salary Loan.', variant: 'destructive' });
        return;
      }
      if (requested > salaryCap) {
        toast({ title: 'Above salary cap', description: `Maximum is UGX ${salaryCap.toLocaleString()} (50% of salary × ${months} months).`, variant: 'destructive' });
        return;
      }
    } else {
      // Evaluation sets the maximum borrowable limit; user chooses any amount up to max_limit
      const maxAllowed = Number(evaluation.max_limit || evaluation.recommended_amount || 0);
      if (requested > maxAllowed + 1) {
        toast({ title: 'Above your limit', description: `Your evaluated maximum is UGX ${maxAllowed.toLocaleString()}. You can request any amount up to this.`, variant: 'destructive' });
        return;
      }
    }

    // Check if borrower has any defaulted loans
    const defaultedLoans = myLoans.filter(l => l.is_defaulted);
    if (defaultedLoans.length > 0) {
      toast({ title: "Blocked", description: "You have an overdue loan. Clear your outstanding balance before requesting a new loan.", variant: "destructive" });
      return;
    }

    // Block new loans only if user has a pending (not yet active) application
    const pendingLoans = myLoans.filter(l => ['pending_guarantor', 'pending_admin', 'approved', 'disbursed', 'counter_offered', 'revision_pending_signature'].includes(l.status));
    if (pendingLoans.length > 0) {
      toast({ title: "Blocked", description: "You have a pending loan application. Wait for it to be processed before requesting a new one.", variant: "destructive" });
      return;
    }
    // Also block if there's a guarantor_declined loan (they should change guarantor instead)
    const declinedLoans = myLoans.filter(l => l.status === 'guarantor_declined');
    if (declinedLoans.length > 0) {
      toast({ title: "Change Guarantor Instead", description: "You have a loan where the guarantor declined. Please select a new guarantor for that application instead of creating a new one.", variant: "destructive" });
      return;
    }

    let guarantor: any = null;
    let guarantor2: any = null;
    if (needsGuarantor) {
      guarantor = employees.find(e => e.id === guarantorId);
      if (!guarantor) return;
      if (guarantor.email === employee.email) {
        toast({ title: "Error", description: "You cannot be your own guarantor", variant: "destructive" });
        return;
      }
      if (guarantorsRequired >= 2) {
        guarantor2 = employees.find(e => e.id === guarantor2Id);
        if (!guarantor2) return;
        if (guarantor2.email === employee.email) {
          toast({ title: "Error", description: "You cannot be your own guarantor", variant: "destructive" });
          return;
        }
        if (guarantor2.email === guarantor.email) {
          toast({ title: "Error", description: "The two guarantors must be different people", variant: "destructive" });
          return;
        }
      }
    }

    // Terms & conditions gate — show the prefilled application form for consent first
    if (!consent) {
      setTermsApplication({
        loanTypeLabel: cfg.label,
        loanType,
        requestedAmount: requested,
        evaluationFee: FEE,
        riskCoverFee: riskFee,
        principal: amount,
        monthlyRate,
        dailyRate,
        maxRate,
        durationMonths: months,
        frequency: freq === 'bullet' ? 'Bullet (one final payment)' : freq === 'weekly' ? 'Weekly' : 'Monthly',
        numInstallments,
        installmentAmount: weekly,
        totalInterest: interest,
        totalRepayable: total,
        firstRepaymentDate: getFirstRepaymentDate(new Date(), freq).toLocaleDateString(),
        borrowerName: employee.name,
        borrowerEmail: employee.email,
        borrowerPhone: (employee as any).phone || '',
        borrowerPosition: (employee as any).position || '',
        borrowerDepartment: (employee as any).department || '',
        borrowerSalary: Number((employee as any).salary || 0),
        guarantors: [guarantor, guarantor2].filter(Boolean).map((g: any) => ({ name: g.name, email: g.email, phone: g.phone })),
      });
      setShowTermsDialog(true);
      return;
    }

    setSubmitting(true);
    try {
      const approvalCode = needsGuarantor ? Math.floor(100000 + Math.random() * 900000).toString() : null;
      const approvalCode2 = guarantor2 ? Math.floor(100000 + Math.random() * 900000).toString() : null;

      const { data: insertedLoan, error } = await supabase.from('loans').insert({
        employee_id: employee.id,
        employee_email: employee.email,
        employee_name: employee.name,
        employee_phone: employee.phone || '',
        loan_amount: amount,
        risk_cover_rate: riskRate,
        risk_cover_fee: riskFee,
        interest_rate: monthlyRate,
        daily_interest_rate: dailyRate,
        total_repayable: Math.ceil(total),
        duration_months: months,
        monthly_installment: Math.ceil(weekly),
        weekly_installment: freq === 'weekly' ? Math.ceil(weekly) : null,
        total_weeks: freq === 'weekly' ? totalWeeks : null,
        remaining_balance: Math.ceil(total),
        repayment_frequency: freq,
        status: needsGuarantor ? 'pending_guarantor' : 'pending_admin',
        guarantor_id: needsGuarantor ? guarantor.id : null,
        guarantor_email: needsGuarantor ? guarantor.email : null,
        guarantor_name: needsGuarantor ? guarantor.name : null,
        guarantor_phone: needsGuarantor ? (guarantor.phone || '') : null,
        guarantor_approval_code: approvalCode,
        guarantor_approved: false,
        guarantor2_id: guarantor2 ? guarantor2.id : null,
        guarantor2_email: guarantor2 ? guarantor2.email : null,
        guarantor2_name: guarantor2 ? guarantor2.name : null,
        guarantor2_phone: guarantor2 ? (guarantor2.phone || '') : null,
        guarantor2_approval_code: approvalCode2,
        guarantor2_approved: false,
        loan_type: loanType,
        terms_accepted: true,
        terms_accepted_at: consent.acceptedAt,
        terms_version: consent.version,
        terms_signature: consent.signature,
      } as any).select().single();

      if (error) throw error;

      // The evaluation is attached to the loan by the database when the loan is saved.

      if (needsGuarantor) {
        // Send SMS to guarantor with approval code (primary channel)
        if (guarantor.phone) {
          try {
            await supabase.functions.invoke('send-sms', {
              body: {
                phone: guarantor.phone,
                message: `Great Agro Coffee\nHi ${guarantor.name.split(' ')[0]}, ${employee.name} requested a loan of UGX ${amount.toLocaleString()} for ${months} months and listed you as guarantor. Approval code: ${approvalCode}. Log into the system to approve or reject.`,
                userName: guarantor.name,
                recipientEmail: guarantor.email,
                messageType: 'loan_guarantor_code',
                priority: 'premium',
              },
            });
          } catch (e) {
            console.warn('Guarantor SMS failed, falling back to email:', e);
          }
        }
        // Also send email as backup
        await supabase.functions.invoke('send-transactional-email', {
          body: {
            templateName: 'loan-guarantor-code',
            recipientEmail: guarantor.email,
            idempotencyKey: `loan-guarantor-${guarantor.email}-${Date.now()}`,
            templateData: {
              guarantorName: guarantor.name,
              borrowerName: employee.name,
              loanAmount: amount.toLocaleString(),
              duration: String(months),
              approvalCode,
            },
          }
        });
        // Second guarantor (business loans)
        if (guarantor2) {
          if (guarantor2.phone) {
            try {
              await supabase.functions.invoke('send-sms', {
                body: {
                  phone: guarantor2.phone,
                  message: `Great Agro Coffee\nHi ${guarantor2.name.split(' ')[0]}, ${employee.name} requested an Employee Business Loan of UGX ${amount.toLocaleString()} for ${months} months and listed you as guarantor. Approval code: ${approvalCode2}. Log into the system to approve or reject.`,
                  userName: guarantor2.name,
                  recipientEmail: guarantor2.email,
                  messageType: 'loan_guarantor_code',
                  priority: 'premium',
                },
              });
            } catch (e) { console.warn('Guarantor 2 SMS failed:', e); }
          }
          await supabase.functions.invoke('send-transactional-email', {
            body: {
              templateName: 'loan-guarantor-code',
              recipientEmail: guarantor2.email,
              idempotencyKey: `loan-guarantor2-${guarantor2.email}-${Date.now()}`,
              templateData: {
                guarantorName: guarantor2.name,
                borrowerName: employee.name,
                loanAmount: amount.toLocaleString(),
                duration: String(months),
                approvalCode: approvalCode2,
              },
            }
          });
        }
        toast({ title: "Loan Requested", description: `${guarantor2 ? 'Both guarantors' : 'Guarantor'} notified by SMS. UGX ${FEE.toLocaleString()} evaluation fee${riskFee > 0 ? ` and UGX ${riskFee.toLocaleString()} risk cover fee will be taken from the payout` : ''} — evaluation fee added to principal.` });
      } else {
        toast({ title: "Loan Requested", description: `Pure Salary Loan submitted for admin approval. UGX ${FEE.toLocaleString()} evaluation fee${riskFee > 0 ? ` and UGX ${riskFee.toLocaleString()} risk cover fee will be taken from the payout` : ''} — evaluation fee added to principal.` });
      }
      setShowRequestDialog(false);
      setShowTermsDialog(false);
      setTermsApplication(null);
      setEvaluation(null);

      // Trigger repayment statement slip
      const slipGuarantor = needsGuarantor ? employees.find(e => e.id === guarantorId) : null;
      setRepaymentSlipData({
        employeeName: employee.name,
        employeeEmail: employee.email,
        guarantorName: slipGuarantor?.name || '',
        loanAmount: amount,
        interestRate: monthlyRate,
        dailyRate,
        durationMonths: months,
        totalWeeks: repaymentFrequency === 'monthly' ? months : repaymentFrequency === 'bullet' ? 1 : totalWeeks,
        weeklyInstallment: weekly,
        totalRepayable: total,
        totalInterest: interest,
        loanType,
        repaymentFrequency,
      });
      setShowRepaymentSlip(true);

      setLoanAmount('');
      setDurationMonths('');
      setGuarantorId('');
      setGuarantor2Id('');
      fetchLoans();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const runEvaluation = async () => {
    if (!employee) return;
    const requested = parseFloat(loanAmount) || 0;
    const months = parseInt(durationMonths) || 0;
    if (requested <= 0 || months <= 0) {
      toast({ title: 'Fill amount & duration first', description: 'Enter the loan amount and duration before evaluation.', variant: 'destructive' });
      return;
    }
    if (getGuarantorsRequired(loanType) >= 2 && (!guarantorId || !guarantor2Id)) {
      toast({ title: 'Select both guarantors', description: 'The Employee Business Loan is evaluated against both guarantors — pick them before running the evaluation.', variant: 'destructive' });
      return;
    }
    setEvaluating(true);
    try {
      // A borrower's own check carries guarantors only for the business loan; their finances stay out of the report.
      const gEmails = evaluationGuarantorEmails(isAdmin(), [
        employees.find(e => e.id === guarantorId)?.email,
        employees.find(e => e.id === guarantor2Id)?.email,
      ], loanType);
      const { data, error } = await supabase.functions.invoke('loan-evaluation', {
        body: {
          employee_email: employee.email,
          requested_amount: requested,
          requested_loan_type: loanType,
          requested_duration: months,
          ...(gEmails.length ? { guarantor_emails: gEmails } : {}),
        },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || 'Evaluation failed');
      setEvaluation(data.report);
      setShowEvaluationReport(true);
      const verdict = data.report.decision === 'approve' ? 'Approved ✅' : data.report.decision === 'top_up' ? 'Top-up only ⚠️' : 'Denied ❌';
      toast({ title: `Evaluation: ${verdict}`, description: `Recommended: UGX ${Number(data.report.recommended_amount).toLocaleString()}` });
    } catch (e: any) {
      toast({ title: 'Evaluation error', description: e.message, variant: 'destructive' });
    } finally {
      setEvaluating(false);
    }
  };

  const printEvaluationReport = () => {
    if (!evaluation) return;
    const r = evaluation;
    const h = r.history_summary || {};
    const html = `<!doctype html><html><head><title>Loan Evaluation Report</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 32px; color: #111; max-width: 800px; margin: auto; }
        h1 { color: #047857; border-bottom: 3px solid #047857; padding-bottom: 8px; }
        h2 { color: #064e3b; margin-top: 24px; }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; }
        td, th { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 13px; }
        th { background: #f3f4f6; }
        .verdict { padding: 12px; border-radius: 6px; font-size: 18px; font-weight: bold; text-align: center; margin: 16px 0; }
        .approve { background: #d1fae5; color: #065f46; }
        .top_up { background: #fef3c7; color: #92400e; }
        .deny { background: #fee2e2; color: #991b1b; }
        .factors li { margin: 4px 0; font-size: 13px; }
        .footer { margin-top: 32px; font-size: 11px; color: #666; border-top: 1px solid #ddd; padding-top: 12px; }
      </style></head><body>
      <h1>Great Agro Coffee — Loan Evaluation Report</h1>
      <p><strong>Report ID:</strong> ${r.id}<br/>
      <strong>Date:</strong> ${new Date(r.created_at).toLocaleString()}<br/>
      <strong>Valid Until:</strong> ${new Date(r.valid_until).toLocaleString()}</p>

      <h2>Applicant</h2>
      <table>
        <tr><th>Name</th><td>${r.employee_name || ''}</td></tr>
        <tr><th>Email</th><td>${r.employee_email}</td></tr>
        <tr><th>Monthly Salary</th><td>UGX ${Number(r.salary).toLocaleString()}</td></tr>
        <tr><th>Tenure</th><td>${h.tenure_months || 0} month(s)</td></tr>
        ${h.account_transactions_6mo ? `<tr><th>Company joining date</th><td>${h.employment_join_date ? new Date(h.employment_join_date).toLocaleDateString() : 'Not verified'}</td></tr>` : ''}
      </table>

      <div class="verdict ${r.decision}">VERDICT: ${r.decision === 'approve' ? 'APPROVED' : r.decision === 'top_up' ? 'TOP-UP RECOMMENDED' : 'DENIED'}</div>

      <h2>Evaluation Result</h2>
      <table>
        <tr><th>Maximum Limit</th><td>UGX ${Number(r.max_limit).toLocaleString()}</td></tr>
        <tr><th>Recommended Amount</th><td><strong>UGX ${Number(r.recommended_amount).toLocaleString()}</strong></td></tr>
        <tr><th>Recommended Loan Type</th><td>${r.recommended_loan_type === 'business' ? 'Employee Business Loan' : r.recommended_loan_type === 'long_term' ? 'Long-Term Loan' : 'Quick Loan'}</td></tr>
        <tr><th>Recommended Duration</th><td>${r.recommended_duration_months} month(s)</td></tr>
        <tr><th>Risk Score</th><td>${r.risk_score}/100</td></tr>
      </table>

      <h2>Borrower History</h2>
      <table>
        <tr><th>Completed Loans</th><td>${h.completed_loans || 0}</td></tr>
        <tr><th>Defaulted / Overdue</th><td>${h.defaulted_loans || 0}</td></tr>
        <tr><th>Active / Pending</th><td>${h.active_loans || 0}</td></tr>
        <tr><th>Outstanding Balance</th><td>UGX ${Number(h.outstanding || 0).toLocaleString()}</td></tr>
        <tr><th>Repayments (last 6 months)</th><td>${h.repayments_6mo_count || 0} totaling UGX ${Number(h.repayments_6mo_total || 0).toLocaleString()}</td></tr>
        <tr><th>Wallet Balance</th><td>UGX ${Number(h.wallet_balance || 0).toLocaleString()}</td></tr>
      </table>

      <h2>Factors Considered</h2>
      ${h.account_transactions_6mo ? `<h2>Wallet activity — last six months</h2><table>
        <tr><th>Transactions checked</th><td>${Number(h.account_transactions_6mo.transaction_count)}</td></tr>
        <tr><th>Months with activity</th><td>${Number(h.account_transactions_6mo.active_months)}</td></tr>
        <tr><th>Money received</th><td>UGX ${Number(h.account_transactions_6mo.credits).toLocaleString()}</td></tr>
        <tr><th>Money taken out</th><td>UGX ${Number(h.account_transactions_6mo.debits).toLocaleString()}</td></tr>
        <tr><th>Recorded salary credits</th><td>UGX ${Number(h.account_transactions_6mo.salary_credits).toLocaleString()}</td></tr>
        <tr><th>Loan credits (not business income)</th><td>UGX ${Number(h.account_transactions_6mo.loan_disbursement_credits).toLocaleString()}</td></tr>
      </table>` : ''}
      <ul class="factors">${(r.factors || []).map((f: string) => `<li>${f}</li>`).join('')}</ul>

      <h2>Evaluation Fee</h2>
      <table>
        <tr><th>Fee Amount</th><td>UGX ${Number(r.fee_amount).toLocaleString()}</td></tr>
        <tr><th>Charge Method</th><td>${r.fee_charged ? (r.fee_charge_method === 'loan_principal' ? 'Added to loan principal' : 'Deducted from wallet') : 'Pending — added to principal upon submission, or deducted from wallet on denial'}</td></tr>
      </table>

      <div class="footer">
        This report is generated by the Great Agro Coffee loan evaluation engine and is valid for 7 days.
        The recommendation is binding for system enforcement; the requested amount cannot exceed the recommended limit.
      </div>
      <script>window.onload = () => window.print();</script>
      </body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  const handleGuarantorApproval = async (approve: boolean) => {
    if (!pendingGuarantorLoan) return;

    const isSecondSlot = pendingGuarantorLoan.guarantor2_email === employee?.email;
    const expectedCode = isSecondSlot
      ? pendingGuarantorLoan.guarantor2_approval_code
      : pendingGuarantorLoan.guarantor_approval_code;

    if (approve && guarantorCode.replace(/\D/g, '') !== String(expectedCode ?? '').replace(/\D/g, '')) {
      toast({ title: "Error", description: "Invalid approval code", variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      const needsBoth = !!pendingGuarantorLoan.guarantor2_email;
      const otherApproved = isSecondSlot
        ? !!pendingGuarantorLoan.guarantor_approved
        : !!pendingGuarantorLoan.guarantor2_approved;
      const allApproved = !needsBoth || otherApproved;

      let updateData: any;
      if (approve) {
        updateData = isSecondSlot
          ? { guarantor2_approved: true, guarantor2_approved_at: new Date().toISOString() }
          : { guarantor_approved: true, guarantor_approved_at: new Date().toISOString() };
        if (allApproved && !pendingGuarantorLoan.approved_via_appeal) updateData.status = 'pending_admin';
      } else {
        updateData = isSecondSlot
          ? { guarantor2_declined: true, guarantor2_approved: false, status: 'guarantor_declined', admin_rejection_reason: 'Guarantor declined' }
          : { guarantor_declined: true, guarantor_approved: false, status: 'guarantor_declined', admin_rejection_reason: 'Guarantor declined' };
      }

      const { error } = await (supabase as any).from('loans').update(updateData).eq('id', pendingGuarantorLoan.id);
      if (error) throw error;

      // Appeal loans: admins already decided — release once all guarantors have signed
      const isAppealLoan = !!pendingGuarantorLoan.approved_via_appeal;
      if (approve && allApproved && isAppealLoan) {
        const { data: fin } = await supabase.functions.invoke('loan-appeal-disburse', { body: { action: 'finalize', loan_id: pendingGuarantorLoan.id } });
        if (fin && fin.ok === false) console.warn('appeal finalize', fin.error);
      }

      // Notify borrower via SMS + email
      await supabase.functions.invoke('send-sms', {
        body: { phone: pendingGuarantorLoan.employee_phone, message: approve ? `Dear ${pendingGuarantorLoan.employee_name}, your guarantor ${employee?.name} has approved your loan request. ${allApproved ? (isAppealLoan ? 'Your appeal loan has been sent to your wallet.' : 'It is now pending admin approval.') : 'Waiting for your other guarantor to approve.'}` : `Dear ${pendingGuarantorLoan.employee_name}, your guarantor ${employee?.name} has declined your loan request. Log in to select a new guarantor for the same application.`, userName: pendingGuarantorLoan.employee_name, messageType: 'loan_guarantor_response' }
      });
      await supabase.functions.invoke('send-transactional-email', {
        body: { templateName: 'loan-guarantor-response', recipientEmail: pendingGuarantorLoan.employee_email, idempotencyKey: `guarantor-response-${pendingGuarantorLoan.id}-${isSecondSlot ? 'g2' : 'g1'}-${approve}`, templateData: { borrowerName: pendingGuarantorLoan.employee_name, guarantorName: employee?.name || '', loanAmount: pendingGuarantorLoan.loan_amount.toLocaleString(), durationMonths: String(pendingGuarantorLoan.duration_months), isApproved: approve } }
      });

      toast({ title: approve ? "Loan Guaranteed" : "Loan Declined", description: approve ? (allApproved ? (pendingGuarantorLoan.approved_via_appeal ? "Appeal loan released to the borrower" : "The loan is now pending admin approval") : "Recorded — waiting for the second guarantor") : "The borrower will be notified" });
      setPendingGuarantorLoan(null);
      setGuarantorCode('');
      fetchLoans();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminApproval = async (loanId: string, approve: boolean, rejectionReason?: string) => {
    if (!employee || submitting) return;
    setSubmitting(true);
    try {
      // A loan is approved, and its money released, from the approver's phone: sent there, nothing decided here.
      if (approve && await finishOnPhone([`loan:${loanId}`])) return;
      const { data: loan, error: readError } = await supabase.from('loans').select('*').eq('id', loanId).single();
      if (readError) throw readError;
      if (!loan) throw new Error('Loan not found. Refresh the queue.');
      if (!isAdmin()) throw new Error('Administrator access is required.');
      const actor = employee.email.toLowerCase();
      if ([loan.employee_email, loan.guarantor_email, loan.guarantor2_email].some(email => email?.toLowerCase() === actor)) {
        throw new Error('Another administrator must review a loan requested or guaranteed by you.');
      }
      if (approve) {
        const block = loanApprovalBlock(loan, employee.email, isAdmin());
        if (block) throw new Error(block);
      } else if (!['pending_admin', 'revision_pending_signature'].includes(loan.status)) {
        throw new Error('This loan is no longer awaiting review. Refresh the queue.');
      }

      if (approve) {
        const isPureSalary = loan.loan_type === 'pure_salary';
        const isWeekly = loan.repayment_frequency === 'weekly';
        const startDate = new Date();
        const endDate = new Date();
        endDate.setMonth(endDate.getMonth() + loan.duration_months);

        // Pure Salary Loan: anchored to the 27th payroll date. Other types: anchored to disbursement.
        const computePureSalaryFirstDue = (start: Date) => {
          // First payroll on or after start date
          const d = new Date(start);
          if (d.getDate() > 27) {
            d.setMonth(d.getMonth() + 1);
          }
          d.setDate(27);
          return d;
        };
        const nextDeduction = isPureSalary
          ? computePureSalaryFirstDue(startDate)
          : getFirstRepaymentDate(startDate, (loan.repayment_frequency || 'monthly') as RepaymentFrequency);

        // Evaluation fee (10k) is baked into loan_amount/total_repayable as profit,
        // but it must NOT be sent to the borrower's wallet — only the requested amount is disbursed.
        const EVAL_FEE = 10000;
        const isTopUpLoan = !!(loan as any).is_topup;
        const RISK_FEE = isTopUpLoan ? 0 : Number((loan as any).risk_cover_fee || 0);
        const requestedDisbursement = isTopUpLoan
          ? Math.max(0, (loan.original_loan_amount || loan.loan_amount) - EVAL_FEE - Number((loan as any).topup_installment_deduction || 0))
          : Math.max(0, loan.loan_amount - EVAL_FEE - RISK_FEE);

        if (isTopUpLoan && (loan as any).parent_loan_id) {
          const settled: string[] = (loan as any).topup_settled_installments || [];
          const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kampala' });
          const { data: od, error: odErr } = await supabase.from('loan_repayments').select('id')
            .eq('loan_id', (loan as any).parent_loan_id).in('status', ['pending', 'partial', 'overdue']).lt('due_date', todayIso);
          if (odErr) throw odErr;
          if ((od || []).some((r: any) => !settled.includes(r.id))) {
            throw new Error('The borrower now has an overdue installment on the loan being topped up. Ask them to pay it and request the top-up again.');
          }
        }

        // Update loan status
        const { error } = await supabase.from('loans').update({
          admin_approved: true,
          admin_approved_by: employee.email,
          admin_approved_at: new Date().toISOString(),
          status: 'active',
          start_date: startDate.toISOString().split('T')[0]!,
          end_date: endDate.toISOString().split('T')[0]!,
          next_deduction_date: nextDeduction.toISOString().split('T')[0]!,
          disbursed_amount: requestedDisbursement,
        }).eq('id', loanId);
        if (error) throw error;

        // Create repayment schedule using flat interest (equal installments)
        const repayments = [];
        if (isPureSalary) {
          // Borrower's salary determines installment size (50% per payroll)
          const { data: borrowerEmp } = await supabase
            .from('employees')
            .select('salary')
            .eq('email', loan.employee_email)
            .single();
          const salaryNum = Number(borrowerEmp?.salary || 0);
          const halfSalary = Math.max(1, Math.floor(salaryNum * 0.5));
          const total = Number(loan.total_repayable) || 0;

          let remaining = total;
          let installmentNumber = 0;

          // Mid-month rule: if loan starts before payday (27th), the FIRST cycle takes BOTH halves
          // of that month's salary — 50% on the 27th (regular installment), and the frozen other
          // 50% on the last day of the same month.
          const startedBeforePayday = startDate.getDate() < 27;

          // Installment 1: regular 27th deduction of the starting month (or next month if past 27)
          const firstDue = computePureSalaryFirstDue(startDate);
          const firstAmt = Math.min(halfSalary, remaining);
          installmentNumber += 1;
          repayments.push({
            loan_id: loanId,
            installment_number: installmentNumber,
            amount_due: Math.ceil(firstAmt),
            due_date: firstDue.toISOString().split('T')[0],
          });
          remaining -= firstAmt;

          // Mid-month freeze release: same month's last day, 50% of salary
          if (startedBeforePayday && remaining > 0) {
            const freezeDate = new Date(firstDue.getFullYear(), firstDue.getMonth() + 1, 0);
            const freezeAmt = Math.min(halfSalary, remaining);
            installmentNumber += 1;
            repayments.push({
              loan_id: loanId,
              installment_number: installmentNumber,
              amount_due: Math.ceil(freezeAmt),
              due_date: freezeDate.toISOString().split('T')[0],
            });
            remaining -= freezeAmt;
          }

          // Remaining months: 50% on each subsequent 27th until cleared
          let cursor = new Date(firstDue);
          while (remaining > 0) {
            cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 27);
            const amt = Math.min(halfSalary, remaining);
            installmentNumber += 1;
            repayments.push({
              loan_id: loanId,
              installment_number: installmentNumber,
              amount_due: Math.ceil(amt),
              due_date: cursor.toISOString().split('T')[0],
            });
            remaining -= amt;
          }
        } else if (isWeekly) {
          const numWeeks = loan.total_weeks || (loan.duration_months * 4);
          const weeklyInstallment = loan.weekly_installment || Math.ceil(loan.total_repayable / numWeeks);
          const totalInterest = loan.total_repayable - loan.loan_amount;
          const weeklyInterest = Math.round(totalInterest / numWeeks);
          const weeklyPrincipal = Math.round(loan.loan_amount / numWeeks);
          
          for (let i = 1; i <= numWeeks; i++) {
            const dueDate = new Date(startDate);
            dueDate.setDate(dueDate.getDate() + (i * 7));
            repayments.push({
              loan_id: loanId,
              installment_number: i,
              amount_due: i === numWeeks ? Math.ceil(loan.total_repayable - (weeklyInstallment * (numWeeks - 1))) : weeklyInstallment,
              due_date: dueDate.toISOString().split('T')[0],
            });
          }
        } else {
          const isBullet = loan.repayment_frequency === 'bullet';
          const numInstallments = isBullet ? 1 : loan.duration_months;
          for (let i = 1; i <= numInstallments; i++) {
            // Anchor installments on the disbursement day: 1 month after, 2 months after, etc.
            const dueDate = new Date(startDate);
            if (isBullet) {
              dueDate.setMonth(dueDate.getMonth() + loan.duration_months);
            } else {
              dueDate.setMonth(dueDate.getMonth() + i);
            }
            repayments.push({
              loan_id: loanId,
              installment_number: i,
              amount_due: Math.ceil(loan.total_repayable / numInstallments),
              due_date: dueDate.toISOString().split('T')[0],
            });
          }
        }
        await supabase.from('loan_repayments').insert((repayments! as any));

        // For top-up loans: close parent loan and only disburse the additional amount
        const isTopUp = !!(loan as any).is_topup;
        const parentLoanId = (loan as any).parent_loan_id;
        
        if (isTopUp && parentLoanId) {
          // Close the parent loan (mark as topped_up)
          await supabase.from('loans').update({
            status: 'topped_up',
            remaining_balance: 0,
          } as any).eq('id', parentLoanId);
          
          // Installments due within 7 days were paid from the top-up money
          const settledIds: string[] = (loan as any).topup_settled_installments || [];
          if (settledIds.length) {
            const { data: sRows } = await supabase.from('loan_repayments').select('id,amount_due').in('id', settledIds);
            for (const r of (sRows || []) as any[]) {
              await supabase.from('loan_repayments').update({ status: 'paid', amount_paid: r.amount_due, paid_date: new Date().toISOString().split('T')[0], deducted_from: 'topup', payment_reference: 'TOPUP-' + loanId } as any).eq('id', r.id);
            }
          }
          if (settledIds.length) supabase.functions.invoke('loan-topup-alert', { body: { event: 'topup_deducted', loan_id: loanId } }).catch(() => {});
          // Delete remaining installments for parent loan
          await supabase.from('loan_repayments').delete()
            .eq('loan_id', parentLoanId)
            .eq('status', 'pending');
        }

        // Add to borrower's wallet via ledger
        // Disburse only the requested amount (loan_amount minus the 10k evaluation fee
        // which the company keeps as profit and recovers via repayment).
        const disbursedAmount = requestedDisbursement;
        const borrowerEmployee = await supabase.from('employees').select('auth_user_id').eq('email', loan.employee_email).single();
        if (borrowerEmployee.data?.auth_user_id) {
          await supabase.from('ledger_entries').insert({
            user_id: borrowerEmployee.data.auth_user_id,
            entry_type: 'DEPOSIT',
            amount: disbursedAmount,
            reference: 'LOAN-DISBURSE-' + loanId,
            metadata: { 
              loan_id: loanId, 
              duration_months: loan.duration_months, 
              interest_rate: loan.interest_rate, 
              principal: loan.loan_amount, 
              evaluation_fee: EVAL_FEE,
              risk_cover_fee: RISK_FEE,
              source: isTopUp ? 'loan_topup_disbursement' : 'loan_disbursement',
              repayment_frequency: loan.repayment_frequency || 'monthly',
              ...(isTopUp ? { parent_loan_id: parentLoanId, additional_amount: disbursedAmount, rolled_over_balance: loan.loan_amount - disbursedAmount } : {}),
            },
          });
        }

        // SMS to borrower with repayment details
        const firstRepaymentDate = isPureSalary
          ? computePureSalaryFirstDue(startDate)
          : getFirstRepaymentDate(startDate, (loan.repayment_frequency || 'monthly') as RepaymentFrequency);
        const repaymentDateStr = firstRepaymentDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
        const installmentAmount = isWeekly
          ? Math.ceil(loan.total_repayable / (loan.total_weeks || Math.ceil((loan.duration_months * 30) / 7)))
          : Math.ceil(loan.total_repayable / loan.duration_months);
        const scheduleLabel = isWeekly ? 'week' : 'month';
        const numInstallments = isWeekly ? (loan.total_weeks || Math.ceil((loan.duration_months * 30) / 7)) : loan.duration_months;

        const smsMsg = isTopUp 
          ? `Dear ${loan.employee_name}, your loan TOP-UP has been approved! Additional UGX ${disbursedAmount.toLocaleString()} disbursed to your wallet. New total loan: UGX ${loan.loan_amount.toLocaleString()}. Repayment: UGX ${installmentAmount.toLocaleString()}/${scheduleLabel} for ${numInstallments} ${scheduleLabel}(s). First deduction: ${repaymentDateStr}. Total repayable: UGX ${loan.total_repayable.toLocaleString()}. - Great Agro Coffee`
          : `Dear ${loan.employee_name}, your loan of UGX ${loan.loan_amount.toLocaleString()} has been approved and disbursed to your wallet. Repayment: UGX ${installmentAmount.toLocaleString()}/${scheduleLabel} for ${numInstallments} ${scheduleLabel}(s). First deduction: ${repaymentDateStr}. Total repayable: UGX ${loan.total_repayable.toLocaleString()}. - Great Agro Coffee`;

        await supabase.functions.invoke('send-sms', {
          body: {
            phone: loan.employee_phone,
            message: smsMsg,
            userName: loan.employee_name,
            messageType: 'loan_approved'
          }
        });

        // Generate loan agreement PDF
        const borrowerEmp = await supabase.from('employees').select('phone, position, department, salary').eq('email', loan.employee_email).single();
        const guarantorEmp = await supabase.from('employees').select('phone, email').eq('name', loan.guarantor_name!).single();
        
        const pdfBlob = await generateLoanAgreementPdf({
          loanId: loanId,
          loanType: loan.loan_type === 'business' ? 'Employee Business Loan' : loan.loan_type === 'long_term' ? 'Long-Term Loan' : 'Quick Loan',
          principal: loan.loan_amount,
          interestRate: loan.interest_rate,
          dailyRate: loan.daily_interest_rate || Number((loan.interest_rate / 30).toFixed(2)),
          durationMonths: loan.duration_months,
          totalRepayable: loan.total_repayable,
          remainingBalance: loan.total_repayable,
          installmentAmount,
          installmentFrequency: scheduleLabel,
          numInstallments,
          startDate: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
          endDate: new Date(new Date().setMonth(new Date().getMonth() + loan.duration_months)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
          firstDeductionDate: repaymentDateStr,
          approvedBy: employee?.name || 'Administration',
          approvalDate: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
          disbursedAmount,
          isTopUp,
          employeeName: loan.employee_name,
          employeeEmail: loan.employee_email,
          employeeId: '',
          employeePhone: borrowerEmp.data?.phone || loan.employee_phone || '',
          employeePosition: borrowerEmp.data?.position || '',
          employeeDepartment: borrowerEmp.data?.department || '',
          employeeSalary: borrowerEmp.data?.salary || 0,
          guarantorName: loan.guarantor_name || '',
          guarantorEmail: guarantorEmp.data?.email || loan.guarantor_email || '',
          guarantorPhone: guarantorEmp.data?.phone || '',
        });

        // Upload PDF to storage
        const pdfPath = `loan-agreements/LOAN-${loanId.substring(0, 8)}-${Date.now()}.pdf`;
        const pdfFile = new File([pdfBlob], pdfPath.split('/').pop() || 'loan-agreement.pdf', { type: 'application/pdf' });
        const { error: uploadErr } = await supabase.storage.from('loan-documents').upload(pdfPath, pdfFile, { upsert: true });
        let pdfUrl = '';
        if (uploadErr) {
          console.error('PDF upload failed:', uploadErr);
        } else {
          const { data: signedUrl } = await supabase.storage.from('loan-documents').createSignedUrl(pdfPath, 60 * 60 * 24 * 30);
          pdfUrl = signedUrl?.signedUrl || '';
          console.log('PDF signed URL:', pdfUrl);
        }

        const templateData = {
          employeeName: loan.employee_name,
          loanAmount: loan.loan_amount.toLocaleString(),
          interestRate: String(loan.interest_rate),
          dailyRate: String(loan.daily_interest_rate || (loan.interest_rate / 30).toFixed(2)),
          durationMonths: String(loan.duration_months),
          totalRepayable: loan.total_repayable.toLocaleString(),
          installmentAmount: installmentAmount.toLocaleString(),
          installmentFrequency: scheduleLabel,
          numInstallments: String(numInstallments),
          firstDeductionDate: repaymentDateStr,
          guarantorName: loan.guarantor_name || '',
          loanType: loan.loan_type === 'business' ? 'Employee Business Loan' : loan.loan_type === 'long_term' ? 'Long-Term Loan' : 'Quick Loan',
          approvedBy: employee?.name || 'Administration',
          approvalDate: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
          disbursedAmount: disbursedAmount.toLocaleString(),
          isTopUp,
          pdfDownloadUrl: pdfUrl,
        };

        // Send to borrower
        await supabase.functions.invoke('send-transactional-email', {
          body: {
            templateName: 'loan-approval-details',
            recipientEmail: loan.employee_email,
            idempotencyKey: `loan-approval-${loanId}`,
            templateData,
          }
        });

        // Send guarantor copy
        const gEmail = guarantorEmp.data?.email || loan.guarantor_email;
        if (gEmail) {
          await supabase.functions.invoke('send-transactional-email', {
            body: {
              templateName: 'loan-approval-details',
              recipientEmail: gEmail,
              idempotencyKey: `loan-approval-guarantor-${loanId}`,
              templateData: { ...templateData, isGuarantorCopy: true },
            }
          });
        }

        toast({ title: "Loan Approved", description: "Loan disbursed, PDF generated & emailed to borrower and guarantor" });
      } else {
        const { data: rejected, error: rejectError } = await supabase.from('loans').update({
          status: 'rejected',
          admin_rejection_reason: rejectionReason || 'Admin declined',
        }).eq('id', loanId).eq('status', loan.status).select('id').single();
        if (rejectError) throw rejectError;
        if (!rejected) throw new Error('Loan changed. Refresh before reviewing again.');

        await supabase.functions.invoke('send-sms', {
          body: { phone: loan.employee_phone, message: `Dear ${loan.employee_name}, your loan request of UGX ${loan.loan_amount.toLocaleString()} has been declined. Reason: ${rejectionReason || 'Not specified'}.`, userName: loan.employee_name, messageType: 'loan_rejected' }
        });
        await supabase.functions.invoke('send-transactional-email', {
          body: { templateName: 'loan-rejected', recipientEmail: loan.employee_email, idempotencyKey: `loan-rejected-${loanId}`, templateData: { employeeName: loan.employee_name, loanAmount: loan.loan_amount.toLocaleString(), rejectionReason: rejectionReason || 'Not specified', loanType: loan.loan_type === 'business' ? 'Employee Business Loan' : loan.loan_type === 'long_term' ? 'Long-Term Loan' : 'Quick Loan' } }
        });

        toast({ title: "Loan Rejected" });
      }
      fetchLoans();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEarlyRepayment = async () => {
    if (!selectedLoanForPayment || !employee) return;
    const amount = parseFloat(earlyPayAmount) || 0;
    if (amount <= 0) {
      toast({ title: "Error", description: "Enter a valid amount", variant: "destructive" });
      return;
    }
    const earlyPayoff = calculateEarlyPayoff(selectedLoanForPayment);
    if (amount > earlyPayoff) {
      toast({ title: "Error", description: `Max payable is UGX ${earlyPayoff.toLocaleString()} (daily pro-rata interest)`, variant: "destructive" });
      return;
    }
    if (!earlyPayMethod) {
      toast({ title: "Error", description: "Select a payment method", variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      if (earlyPayMethod === 'mobile_money') {
        toast({ title: 'Use MoMo repayment dialog', description: 'Mobile money repayments must go through the MoMo repayment flow so the money is actually collected.', variant: 'destructive' });
        setSubmitting(false);
        return;
      }

      // ALL non-MoMo repayments (wallet, cash, bank) go through the
      // service-role edge function: it posts the ledger debit FIRST,
      // then updates the loan. If the ledger insert fails, the loan is
      // NOT marked paid. This is the only way to keep wallet + loan
      // state consistent (client-side inserts are blocked by RLS).
      const { data: repayResult, error: repayErr } = await supabase.functions.invoke('record-loan-repayment', {
        body: {
          loan_id: selectedLoanForPayment.id,
          amount,
          method: earlyPayMethod,
          notes: earlyPayNotes,
          close_loan: amount >= earlyPayoff,
        },
      });
      if (repayErr) throw new Error(repayErr.message || 'Failed to record repayment');
      if (!repayResult?.ok) throw new Error(repayResult?.error || 'Repayment failed');
      const isFullPayoff = repayResult.is_fully_paid;
      const newBalance = repayResult.new_remaining_balance;

      // Send loan repayment confirmation email
      try {
        await supabase.functions.invoke('send-transactional-email', {
          body: {
            templateName: 'loan-repayment',
            recipientEmail: selectedLoanForPayment.employee_email,
            idempotencyKey: `loan-repay-${selectedLoanForPayment.id}-${Date.now()}`,
            templateData: {
              employeeName: selectedLoanForPayment.employee_name,
              installmentNumber: '',
              amountDue: amount.toLocaleString(),
              amountCollected: amount.toLocaleString(),
              sources: `${earlyPayMethod === 'wallet' ? 'Wallet' : earlyPayMethod}: UGX ${amount.toLocaleString()}`,
              remainingBalance: newBalance.toLocaleString(),
              isFullyPaid: newBalance <= 0,
              isVoluntaryPayment: true,
            },
          },
        });
      } catch (emailErr) {
        console.error('Failed to send loan repayment email:', emailErr);
      }

      toast({ 
        title: "Payment Recorded", 
        description: `UGX ${amount.toLocaleString()} paid via ${earlyPayMethod}. ${newBalance <= 0 ? 'Loan fully paid off!' : `Remaining: UGX ${newBalance.toLocaleString()}`}`,
        duration: 6000,
      });

      setShowEarlyPayDialog(false);
      setEarlyPayAmount('');
      setEarlyPayMethod('');
      setEarlyPayNotes('');
      setSelectedLoanForPayment(null);
      fetchLoans();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  // Mobile Money Loan Repayment via GosentePay
  const handleMomoRepayment = async () => {
    if (!momoRepayLoan || !employee) return;
    const amount = parseFloat(momoRepayAmount) || 0;
    if (amount <= 0 || amount < 500) {
      toast({ title: "Error", description: "Minimum amount is UGX 500", variant: "destructive" });
      return;
    }

    // Calculate max payable using daily pro-rata interest
    let maxPayable = calculateEarlyPayoff(momoRepayLoan);

    if (amount > maxPayable) {
      toast({ title: "Error", description: `Max payable is UGX ${maxPayable.toLocaleString()}`, variant: "destructive" });
      return;
    }
    if (!momoRepayPhone) {
      toast({ title: "Error", description: "Enter your phone number", variant: "destructive" });
      return;
    }

    setMomoRepayLoading(true);
    setMomoRepayStatus('processing');
    try {
      // Get user auth id for creating transaction record
      const { data: borrowerEmp } = await supabase.from('employees').select('auth_user_id').eq('email', momoRepayLoan.employee_email).single();
      if (!borrowerEmp?.auth_user_id) {
        throw new Error('Could not find your account. Please contact admin.');
      }

      // Create unique ref for this loan repayment
      const txRef = `LOANREPAY-${momoRepayLoan.id.slice(0, 8)}-${Date.now()}`;

      // Normalize phone
      let cleanPhone = momoRepayPhone.replace(/\+/g, '').replace(/\s/g, '');
      if (cleanPhone.startsWith('0')) cleanPhone = '256' + cleanPhone.slice(1);
      if (!cleanPhone.startsWith('256')) cleanPhone = '256' + cleanPhone;

      // Create mobile_money_transactions record so callback can process it
      const { error: txInsertErr } = await supabase.from('mobile_money_transactions').insert({
        user_id: borrowerEmp.auth_user_id,
        transaction_ref: txRef,
        transaction_type: 'loan_repayment',
        amount: amount,
        phone: cleanPhone,
        status: 'pending',
        provider: 'yo_payments',
        withdrawal_id: momoRepayLoan.id, // Store loan_id in withdrawal_id field
      });

      if (txInsertErr) throw new Error('Failed to create transaction record');

      // Refresh the session before invoking the edge function. An expired JWT
      // causes the Supabase platform to return 401 before our code runs.
      const { data: sessionData } = await supabase.auth.getSession();
      let accessToken = sessionData?.session?.access_token;
      if (!accessToken) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        accessToken = refreshed?.session?.access_token;
      }
      if (!accessToken) {
        await supabase.from('mobile_money_transactions').update({ status: 'failed' }).eq('transaction_ref', txRef);
        throw new Error('Your session expired. Please sign in again to repay.');
      }

      // Use deposit API (sends push notification to user's phone)
      const { data: result, error: fnErr } = await supabase.functions.invoke('gosentepay-deposit', {
        body: {
          phone: cleanPhone,
          amount: amount,
          email: employee.email,
          ref: txRef,
        },
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const outcome = await depositPromptOutcome(result, fnErr);
      if (outcome.kind === 'refused') {
        // Only a refusal with a stated reason is a failure; the prompt never went out.
        await supabase.from('mobile_money_transactions').update({ status: 'failed' }).eq('transaction_ref', txRef);
        throw new Error(outcome.reason);
      }

      // Sent, or possibly sent: the saved request stays pending so an approved prompt is still applied to the loan.
      setMomoRepayStatus('success');
      if (outcome.kind === 'sent') {
        toast({
          title: "Payment Request Sent! 📱",
          description: `A payment prompt has been sent to ${momoRepayPhone}. Please approve the payment of UGX ${amount.toLocaleString()} on your phone. Your loan balance will update automatically once confirmed.`,
          duration: 15000,
        });
      } else {
        toast({
          title: "Payment Request Not Confirmed",
          description: `${PROMPT_UNKNOWN_WORDS} If you approve it, your loan balance will update automatically.`,
          duration: 20000,
        });
      }
      
      // Poll for transaction completion
      const pollInterval = setInterval(async () => {
        const { data: tx } = await supabase.from('mobile_money_transactions')
          .select('status')
          .eq('transaction_ref', txRef)
          .single();
        
        if (tx?.status === 'completed') {
          clearInterval(pollInterval);
          toast({
            title: "Loan Payment Confirmed! ✅",
            description: `UGX ${amount.toLocaleString()} has been deducted from your loan balance.`,
            duration: 8000,
          });
          fetchLoans();
        } else if (tx?.status === 'failed') {
          clearInterval(pollInterval);
          toast({
            title: "Payment Failed ❌",
            description: "The payment was not completed. Please try again.",
            variant: "destructive",
            duration: 8000,
          });
        }
      }, 5000);

      // Stop polling after 2 minutes
      setTimeout(() => clearInterval(pollInterval), 120000);

      setTimeout(() => {
        setShowMomoRepayDialog(false);
        setMomoRepayStatus('idle');
        setMomoRepayAmount('');
        setMomoRepayPhone('');
        setMomoRepayLoan(null);
      }, 3000);

    } catch (err: any) {
      setMomoRepayStatus('failed');
      toast({ title: "Payment Failed ❌", description: err.message || 'Payment request failed. Try again.', variant: "destructive", duration: 8000 });
    } finally {
      setMomoRepayLoading(false);
    }
  };

  // Calculate early payoff amount with daily pro-rata interest
  const calculateEarlyPayoff = (loan: any) => {
    if (!loan?.start_date || !loan?.loan_amount) return loan?.remaining_balance || 0;
    const daysHeld = Math.max(1, Math.floor((Date.now() - new Date(loan.start_date).getTime()) / (1000 * 60 * 60 * 24)));
    // Use the loan's own monthly rate to derive daily interest (e.g. 15%/mo Quick = 0.5%/day)
    const monthlyRate = LOAN_TYPE_CONFIG[(loan.loan_type || 'quick') as LoanType]?.monthlyRate
      ?? Number(loan.interest_rate)
      ?? 15;
    // One division at the end, as the server does, so both reach the same whole shilling.
    const interestForDaysHeld = Math.ceil((loan.loan_amount * monthlyRate * daysHeld) / 3000);
    const principalOwed = loan.loan_amount - (loan.paid_amount || 0);
    // Penalties already charged are owed too, and the payoff is never more than the scheduled balance.
    // The server works this out again (loan_early_payoff) and decides whether a payment closes the loan.
    const early = Math.max(0, Math.ceil(principalOwed + interestForDaysHeld + (Number(loan.penalty_amount) || 0)));
    const scheduled = Math.ceil(Number(loan.remaining_balance) || 0);
    return scheduled > 0 ? Math.min(early, scheduled) : early;
  };

  // Wallet-based Loan Repayment
  const handleWalletRepayment = async (forceOd = false) => {
    if (!walletRepayLoan || !employee) return;
    const amount = parseFloat(walletRepayAmount) || 0;
    if (amount <= 0 || amount < 500) {
      toast({ title: "Error", description: "Minimum amount is UGX 500", variant: "destructive" });
      return;
    }

    const earlyPayoff = calculateEarlyPayoff(walletRepayLoan);
    if (amount > earlyPayoff) {
      toast({ title: "Error", description: `Max payable is UGX ${earlyPayoff.toLocaleString()} (daily pro-rata interest)`, variant: "destructive" });
      return;
    }

    // Compute overdraft portion if wallet is short
    const odPortion = Math.max(0, amount - Math.max(0, myWalletBalance));
    if (odPortion > 0 && !odConfirmed && !forceOd) {
      setShowOdConfirm(true);
      return;
    }
    setWalletRepayLoading(true);
    try {
      // Delegate to service-role edge function so the ledger debit and
      // loan update happen atomically. Client-side ledger inserts are
      // blocked by RLS, so this is the only way the wallet actually gets
      // debited (with overdraft absorption) and the loan gets marked paid.
      const { data: repayResult, error: repayErr } = await supabase.functions.invoke('record-loan-repayment', {
        body: {
          loan_id: walletRepayLoan.id,
          amount,
          method: 'wallet',
          // The server works out the shortfall and its 2.75% access fee; this only records the borrower's agreement.
          uses_overdraft: odPortion > 0,
        },
      });
      if (repayErr) throw new Error(repayErr.message || 'Failed to record repayment');
      if (!repayResult?.ok) {
        // The server's balance is the one that counts: show it, so the next try asks about overdraft properly.
        if (repayResult?.needs_overdraft && Number.isFinite(Number(repayResult.wallet))) {
          setMyWalletBalance(Number(repayResult.wallet));
          setOdConfirmed(false);
        }
        throw new Error(repayResult?.error || 'Repayment failed');
      }
      const overdraftFeeCharged = Number(repayResult.overdraft_fee || 0);
      const isFullyPaid = repayResult.is_fully_paid;
      const newRemainingBalance = repayResult.new_remaining_balance;

      // Send loan repayment confirmation email
      try {
        await supabase.functions.invoke('send-transactional-email', {
          body: {
            templateName: 'loan-repayment',
            recipientEmail: walletRepayLoan.employee_email,
            idempotencyKey: `loan-repay-wallet-${walletRepayLoan.id}-${Date.now()}`,
            templateData: {
              employeeName: walletRepayLoan.employee_name,
              installmentNumber: '',
              amountDue: amount.toLocaleString(),
              amountCollected: amount.toLocaleString(),
              sources: `Wallet: UGX ${amount.toLocaleString()}`,
              remainingBalance: newRemainingBalance.toLocaleString(),
              isFullyPaid,
              isVoluntaryPayment: true,
            },
          },
        });
      } catch (emailErr) {
        console.error('Failed to send loan repayment email:', emailErr);
      }

      toast({
        title: isFullyPaid ? "Loan Fully Paid Off! 🎉" : "Wallet Payment Successful! ✅",
        description: `UGX ${amount.toLocaleString()} deducted from your wallet.${overdraftFeeCharged > 0 ? ` Overdraft access fee (2.75%): UGX ${overdraftFeeCharged.toLocaleString()}.` : ''}${isFullyPaid ? '' : ` Remaining: UGX ${newRemainingBalance.toLocaleString()}`}`,
        duration: 8000,
      });

      setShowWalletRepayDialog(false);
      setWalletRepayAmount('');
      setWalletRepayLoan(null);
      setOdConfirmed(false);
      fetchLoans();
      // Update wallet balance
      setMyWalletBalance(prev => prev - amount - overdraftFeeCharged);
    } catch (err: any) {
      toast({ title: "Payment Failed ❌", description: err.message, variant: "destructive" });
    } finally {
      setWalletRepayLoading(false);
    }
  };

  // Change guarantor for a loan where guarantor declined
  const handleAdvanceRepayment = async (forceOd = false) => {
    if (!myActiveAdvance || !employee) return;
    const amount = parseFloat(advanceRepayAmount) || 0;
    if (amount <= 0 || amount < 500) {
      toast({ title: 'Error', description: 'Minimum amount is UGX 500', variant: 'destructive' });
      return;
    }
    const owed = Number(myActiveAdvance.remaining_balance) || 0;
    if (amount > owed) {
      toast({ title: 'Error', description: `Max payable is UGX ${owed.toLocaleString()}`, variant: 'destructive' });
      return;
    }

    const odPortion = Math.max(0, amount - Math.max(0, myWalletBalance));
    if (odPortion > 0 && !advanceOdConfirmed && !forceOd) {
      setShowAdvanceOdConfirm(true);
      return;
    }
    setAdvanceRepayLoading(true);
    try {
      const { data, error } = await supabase.rpc('repay_salary_advance_from_wallet', {
        p_advance_id: myActiveAdvance.id,
        p_amount: amount,
        p_use_overdraft: odPortion > 0,
      });
      if (error) throw new Error(error.message || 'Repayment failed');
      const result: any = data || {};
      const newRemaining = Number(result.new_remaining ?? Math.max(0, owed - amount));
      const isCleared = !!result.cleared;
      const upfrontFee = Number(result.overdraft_fee || 0);

      toast({
        title: isCleared ? 'Advance Fully Repaid 🎉' : 'Advance Payment Successful ✅',
        description: `UGX ${amount.toLocaleString()} deducted from your wallet.${upfrontFee > 0 ? ` Overdraft access fee (2.75%): UGX ${upfrontFee.toLocaleString()}.` : ''}${isCleared ? '' : ` Remaining: UGX ${newRemaining.toLocaleString()}`}`,
        duration: 8000,
      });

      setShowAdvanceRepayDialog(false);
      setAdvanceRepayAmount('');
      setAdvanceOdConfirmed(false);
      setMyWalletBalance(prev => prev - amount - upfrontFee);
      fetchMyAdvance();
    } catch (err: any) {
      toast({ title: 'Repayment Failed ❌', description: err.message, variant: 'destructive' });
    } finally {
      setAdvanceRepayLoading(false);
    }
  };

  const handleChangeGuarantor = async () => {
    if (!changeGuarantorLoan || !employee || !newGuarantorId) return;
    const guarantor = employees.find(e => e.id === newGuarantorId);
    if (!guarantor) return;
    if (guarantor.email === employee.email) {
      toast({ title: "Error", description: "You cannot be your own guarantor", variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      const approvalCode = Math.floor(100000 + Math.random() * 900000).toString();

      const { error } = await supabase.from('loans').update({
        guarantor_id: guarantor.id,
        guarantor_email: guarantor.email,
        guarantor_name: guarantor.name,
        guarantor_phone: guarantor.phone || '',
        guarantor_approval_code: approvalCode,
        guarantor_approved: false,
        guarantor_declined: false,
        status: 'pending_guarantor',
        admin_rejection_reason: null,
      } as any).eq('id', changeGuarantorLoan.id);

      if (error) throw error;

      // SMS to new guarantor
      await supabase.functions.invoke('send-sms', {
        body: {
          phone: guarantor.phone,
          message: `Dear ${guarantor.name}, ${employee.name} has requested you to guarantee a loan of UGX ${changeGuarantorLoan.loan_amount.toLocaleString()} for ${changeGuarantorLoan.duration_months} month(s). Your approval code is: ${approvalCode}. Log into the system to approve or decline.`,
          userName: guarantor.name,
          messageType: 'loan_guarantor_request'
        }
      });
      supabase.functions.invoke('send-transactional-email', { body: { templateName: 'loan-guarantor-code', recipientEmail: guarantor.email, idempotencyKey: `loan-guarantor-change-${changeGuarantorLoan.id}-${approvalCode}`, templateData: { guarantorName: guarantor.name, borrowerName: employee.name, loanAmount: changeGuarantorLoan.loan_amount.toLocaleString(), duration: String(changeGuarantorLoan.duration_months), approvalCode } } }).catch(() => {});

      toast({ title: "New Guarantor Selected", description: `${guarantor.name} has been notified via SMS` });
      setShowChangeGuarantorDialog(false);
      setChangeGuarantorLoan(null);
      setNewGuarantorId('');
      await fetchLoans();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  // Cancel a pending/declined loan
  const handleCancelLoan = async (loan: any) => {
    if (!employee) return;
    const canCancel = ['pending_guarantor', 'pending_admin', 'guarantor_declined', 'admin_rejected'].includes(loan.status);
    if (!canCancel) {
      toast({ title: "Cannot Cancel", description: "Only unapproved loans can be cancelled.", variant: "destructive" });
      return;
    }
    try {
      setSubmitting(true);
      const { error } = await supabase.from('loans').update({
        status: 'cancelled',
        admin_rejection_reason: `Cancelled by borrower: ${employee.name}`,
      } as any).eq('id', loan.id);
      if (error) throw error;
      toast({ title: "Loan Cancelled ✅", description: "Your loan application has been cancelled. You can apply for a new loan." });
      await fetchLoans();
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Failed to cancel loan", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  // Modify a pending/declined loan
  const handleModifyLoan = async () => {
    if (!modifyLoan || !employee || !modifyAmount || !modifyDuration || !modifyGuarantorId) return;
    const guarantor = employees.find(e => e.id === modifyGuarantorId);
    if (!guarantor) return;
    if (guarantor.email === employee.email) {
      toast({ title: "Error", description: "You cannot be your own guarantor", variant: "destructive" });
      return;
    }

    const amount = parseFloat(modifyAmount);
    const months = parseInt(modifyDuration);
    if (!amount || amount <= 0 || !months || months <= 0) {
      toast({ title: "Error", description: "Enter valid amount and duration", variant: "destructive" });
      return;
    }

    // Check limit
    const salary = employee.salary || 0;
    const maxLoan = salary * 5;
    const otherOutstanding = myLoans
      .filter(l => l.id !== modifyLoan.id && ['active', 'pending_guarantor', 'pending_admin'].includes(l.status))
      .reduce((s: number, l: any) => s + (l.remaining_balance || l.loan_amount || 0), 0);
    const availableLimit = Math.max(0, maxLoan - otherOutstanding);
    if (amount > availableLimit) {
      toast({ title: "Exceeds Limit", description: `Max available: UGX ${availableLimit.toLocaleString()}`, variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      const approvalCode = Math.floor(100000 + Math.random() * 900000).toString();
      const monthlyRate = LOAN_TYPE_CONFIG[modifyType].monthlyRate;
      const maxRate = LOAN_TYPE_CONFIG[modifyType].maxRate;
      const interest = getCappedInterest(amount, monthlyRate, months, maxRate);
      const totalRepayable = amount + interest;
      const { totalWeeks } = getLoanSchedule(months);
      const numInstallments = modifyFrequency === 'weekly' ? totalWeeks : modifyFrequency === 'bullet' ? 1 : months;
      const installment = numInstallments > 0 ? Math.ceil(totalRepayable / numInstallments) : 0;

      const { error } = await supabase.from('loans').update({
        loan_amount: amount,
        duration_months: months,
        loan_type: modifyType,
        repayment_frequency: modifyFrequency,
        interest_rate: monthlyRate,
        daily_interest_rate: monthlyRate / 30,
        total_repayable: totalRepayable,
        monthly_installment: installment,
        total_weeks: totalWeeks,
        remaining_balance: totalRepayable,
        guarantor_id: guarantor.id,
        guarantor_email: guarantor.email,
        guarantor_name: guarantor.name,
        guarantor_phone: guarantor.phone || '',
        guarantor_approval_code: approvalCode,
        guarantor_approved: false,
        guarantor_declined: false,
        status: 'pending_guarantor',
        admin_rejection_reason: null,
      } as any).eq('id', modifyLoan.id);

      if (error) throw error;

      // SMS to new guarantor
      await supabase.functions.invoke('send-sms', {
        body: {
          phone: guarantor.phone,
          message: `Dear ${guarantor.name}, ${employee.name} has requested you to guarantee a modified loan of UGX ${amount.toLocaleString()} for ${months} month(s). Your approval code is: ${approvalCode}. Log into the system to approve or decline.`,
          userName: guarantor.name,
          messageType: 'loan_guarantor_request'
        }
      });

      toast({ title: "Loan Modified ✅", description: `Updated and sent to ${guarantor.name} for guarantee` });
      setShowModifyDialog(false);
      setModifyLoan(null);
      await fetchLoans();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  // Handle loan top-up request
  const handleLoanTopUp = async () => {
    if (!topUpLoan || !employee || !topUpGuarantorId) return;
    const additionalAmount = parseFloat(topUpAmount) || 0;
    const months = parseInt(topUpDuration) || topUpLoan.duration_months;
    
    if (additionalAmount <= 0) {
      toast({ title: "Error", description: "Enter a valid top-up amount", variant: "destructive" });
      return;
    }

    const guarantor = employees.find(e => e.id === topUpGuarantorId);
    if (!guarantor) return;
    if (guarantor.email === employee.email) {
      toast({ title: "Error", description: "You cannot be your own guarantor", variant: "destructive" });
      return;
    }

    // Check for pending loans
    const pendingLoans = myLoans.filter(l => ['pending_guarantor', 'pending_admin', 'approved', 'disbursed', 'counter_offered', 'revision_pending_signature'].includes(l.status));
    if (pendingLoans.length > 0) {
      toast({ title: "Blocked", description: "You have a pending loan application. Wait for it to be processed first.", variant: "destructive" });
      return;
    }

    // Top-up rules: no overdue installments; installments due within 7 days are paid from the
    // top-up money; only unpaid principal plus interest accrued to date is rolled over.
    const { data: parentInst, error: instErr } = await supabase.from('loan_repayments')
      .select('id,due_date,amount_due,amount_paid,status').eq('loan_id', topUpLoan.id);
    if (instErr) { toast({ title: "Error", description: "Could not check your installments. Try again.", variant: "destructive" }); return; }
    const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kampala' });
    const topUp = assessTopUp(topUpLoan, (parentInst || []) as any, todayIso, additionalAmount, 10000);
    if (topUp.blocked) {
      if (topUp.overdueCount > 0) supabase.functions.invoke('loan-topup-alert', { body: { event: 'topup_blocked', parent_loan_id: topUpLoan.id } }).catch(() => {});
      toast({ title: "Top-up not allowed", description: topUp.blocked, variant: "destructive" }); return;
    }
    const newPrincipal = topUp.newPrincipal;
    
    // Check 5x salary limit
    const salary = employee.salary || 0;
    const maxLoan = salary * 5;
    // Exclude the parent loan's outstanding from the calculation since it's being rolled over
    const otherOutstanding = myLoans
      .filter(l => l.id !== topUpLoan.id && ['active', 'pending_guarantor', 'pending_admin'].includes(l.status))
      .reduce((s: number, l: any) => s + (l.remaining_balance || l.loan_amount || 0), 0);
    const availableLimit = Math.max(0, maxLoan - otherOutstanding);
    
    if (newPrincipal > availableLimit) {
      toast({ title: "Error", description: `Top-up total UGX ${newPrincipal.toLocaleString()} exceeds your available limit of UGX ${availableLimit.toLocaleString()}`, variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      const freq = topUpFrequency;
      const lType = topUpType;
      const monthlyRate = LOAN_TYPE_CONFIG[lType].monthlyRate;
      const maxRate = LOAN_TYPE_CONFIG[lType].maxRate;
      const dailyRate = monthlyRate / 30;
      const interest = getCappedInterest(newPrincipal, monthlyRate, months, maxRate);
      const total = newPrincipal + interest;
      const { totalWeeks } = getLoanSchedule(months);
      const numInstallments = freq === 'weekly' ? totalWeeks : freq === 'bullet' ? 1 : months;
      const installment = Math.ceil(total / numInstallments);
      const approvalCode = Math.floor(100000 + Math.random() * 900000).toString();

      const { error } = await supabase.from('loans').insert({
        employee_id: employee.id,
        employee_email: employee.email,
        employee_name: employee.name,
        employee_phone: employee.phone || '',
        loan_amount: newPrincipal,
        interest_rate: monthlyRate,
        daily_interest_rate: dailyRate,
        total_repayable: Math.ceil(total),
        duration_months: months,
        monthly_installment: Math.ceil(installment),
        weekly_installment: freq === 'weekly' ? Math.ceil(installment) : null,
        total_weeks: freq === 'weekly' ? totalWeeks : null,
        remaining_balance: Math.ceil(total),
        repayment_frequency: freq,
        status: 'pending_guarantor',
        guarantor_id: guarantor.id,
        guarantor_email: guarantor.email,
        guarantor_name: guarantor.name,
        guarantor_phone: guarantor.phone || '',
        guarantor_approval_code: approvalCode,
        loan_type: lType,
        is_topup: true,
        parent_loan_id: topUpLoan.id,
        original_loan_amount: additionalAmount,
        topup_installment_deduction: topUp.deduction,
        topup_settled_installments: topUp.settledIds,
        topup_rollover_amount: topUp.rollover,
      } as any);

      if (error) throw error;

      // SMS to guarantor
      await supabase.functions.invoke('send-sms', {
        body: {
          phone: guarantor.phone,
          message: `Dear ${guarantor.name}, ${employee.name} has requested you to guarantee a LOAN TOP-UP of UGX ${newPrincipal.toLocaleString()} (carried-over balance UGX ${topUp.rollover.toLocaleString()} + additional UGX ${additionalAmount.toLocaleString()}) for ${months} month(s). Your approval code is: ${approvalCode}. Log into the system to approve or decline.`,
          userName: guarantor.name,
          messageType: 'loan_guarantor_request'
        }
      });

      toast({ title: "Top-Up Requested", description: `Guarantor notified. Carried over: UGX ${topUp.rollover.toLocaleString()}.${topUp.deduction > 0 ? ` UGX ${topUp.deduction.toLocaleString()} for the installment due soon will be taken from the top-up.` : ''} You will receive about UGX ${topUp.payout.toLocaleString()}.` });
      setShowTopUpDialog(false);
      setTopUpLoan(null);
      setTopUpAmount('');
      setTopUpGuarantorId('');
      setTopUpDuration('');
      fetchLoans();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  // Accept or decline a counter offer from admin
  const handleCounterOfferResponse = async (loanId: string, accept: boolean) => {
    if (!employee) return;
    setSubmitting(true);
    try {
      const loan = myLoans.find(l => l.id === loanId);
      if (!loan || loan.status !== 'counter_offered') return;

      if (accept) {
        const newAmount = loan.counter_offer_amount;
        const lType = (loan.loan_type || 'quick') as LoanType;
        const months = loan.duration_months;
        const freq = loan.repayment_frequency;
        const monthlyRate = LOAN_TYPE_CONFIG[lType].monthlyRate;
        const maxRate = LOAN_TYPE_CONFIG[lType].maxRate;

        // Recalculate loan terms with new amount
        const interest = freq === 'bullet'
          ? newAmount * 0.35
          : getCappedInterest(newAmount, monthlyRate, months, maxRate);
        const total = Math.ceil(newAmount + interest);
        const { totalWeeks } = getLoanSchedule(months);

        let installment = 0;
        if (freq === 'bullet') {
          installment = total;
        } else if (freq === 'monthly') {
          installment = months > 0 ? Math.ceil(total / months) : 0;
        } else {
          installment = totalWeeks > 0 ? Math.ceil(total / totalWeeks) : 0;
        }

        const { error } = await (supabase as any).rpc('accept_loan_counter_offer', { p_loan_id: loanId });
        if (error) throw error;

        // Notify admin via SMS
        const { data: admins } = await supabase
          .from('employees')
          .select('name, phone')
          .in('role', ['Administrator', 'Super Admin'])
          .eq('status', 'Active')
          .not('phone', 'is', null);

        for (const admin of (admins || [])) {
          if (admin.phone) {
            await supabase.functions.invoke('send-sms', {
              body: {
                phone: admin.phone,
                message: `Dear ${admin.name}, ${employee.name} has accepted the counter offer of UGX ${newAmount.toLocaleString()} (from UGX ${loan.loan_amount.toLocaleString()}). The loan is now pending your final approval.`,
                userName: admin.name,
                messageType: 'loan_counter_accepted'
              }
            });
          }
        }

        toast({ title: "Counter Offer Accepted", description: `Loan updated to UGX ${newAmount.toLocaleString()} and sent for admin approval` });
      } else {
        const { error } = await (supabase as any).rpc('decline_loan_counter_offer', { p_loan_id: loanId });
        if (error) throw error;

        toast({ title: "Counter Offer Declined", description: "The loan application has been closed" });
      }

      setShowCounterOfferDialog(false);
      setCounterOfferLoan(null);
      fetchLoans();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  // ===== Admin-revised terms: applicant signs before final approval =====
  const [revisionLoan, setRevisionLoan] = useState<any>(null);
  const [revisionPrintLoan, setRevisionPrintLoan] = useState<any>(null);

  const revisionApplication: LoanTermsApplication | null = (React.useMemo(() => {
    const loan = revisionLoan;
    if (!loan) return null;
    const lType = (loan.loan_type || 'quick') as LoanType;
    const cfg = LOAN_TYPE_CONFIG[lType] || LOAN_TYPE_CONFIG.quick;
    const freq = (loan.revision_frequency || loan.repayment_frequency || 'monthly') as RepaymentFrequency;
    const months = Number(loan.revision_duration_months || loan.duration_months || 1);
    const principal = Number(loan.revision_amount || loan.loan_amount || 0);
    const total = Number(loan.revision_total_repayable || loan.total_repayable || 0);
    const installment = Number(loan.revision_installment || 0);
    const numInstallments = installment > 0 ? Math.max(1, Math.ceil(total / installment)) : months;
    const guarantors: { name: string; email?: string; phone?: string }[] = [];
    if (loan.guarantor_name) guarantors.push({ name: loan.guarantor_name, email: loan.guarantor_email, phone: loan.guarantor_phone });
    if (loan.guarantor2_name) guarantors.push({ name: loan.guarantor2_name, email: loan.guarantor2_email, phone: loan.guarantor2_phone });
    return {
      loanTypeLabel: cfg.label,
      loanType: lType,
      requestedAmount: Number(loan.original_loan_amount || loan.loan_amount || 0),
      evaluationFee: 0,
      principal,
      monthlyRate: cfg.monthlyRate,
      dailyRate: getDailyRate(lType),
      maxRate: cfg.maxRate,
      durationMonths: months,
      frequency: freq,
      numInstallments,
      installmentAmount: installment,
      totalInterest: Math.max(0, total - principal),
      totalRepayable: total,
      firstRepaymentDate: getFirstRepaymentDate(new Date(), freq).toLocaleDateString(),
      borrowerName: loan.employee_name,
      borrowerEmail: loan.employee_email,
      borrowerPhone: loan.employee_phone,
      borrowerPosition: employee?.position,
      borrowerDepartment: employee?.department,
      borrowerSalary: employee?.salary,
      guarantors,
      purpose: loan.purpose,
    };
  }, [revisionLoan, employee])! as any);

  const handleSignRevision = async (meta: { version: string; signature: string; acceptedAt: string }) => {
    const loan = revisionLoan;
    if (!loan) return;
    setSubmitting(true);
    try {
      const freq = (loan.revision_frequency || loan.repayment_frequency || 'monthly') as RepaymentFrequency;
      const total = Number(loan.revision_total_repayable || 0);
      const installment = Number(loan.revision_installment || 0);

      const { error } = await (supabase as any).rpc('sign_loan_revision', {
        p_loan_id: loan.id, p_signature: meta.signature, p_terms_version: meta.version, p_accepted_at: meta.acceptedAt,
      });
      if (error) throw error;

      const { data: admins } = await supabase
        .from('employees')
        .select('name, phone')
        .in('role', ['Administrator', 'Super Admin'])
        .eq('status', 'Active')
        .not('phone', 'is', null);
      for (const admin of (admins || [])) {
        if (admin.phone) {
          await supabase.functions.invoke('send-sms', {
            body: {
              phone: admin.phone,
              message: `Dear ${admin.name}, ${loan.employee_name} has signed the revised loan terms (UGX ${Number(loan.revision_amount || 0).toLocaleString()} over ${loan.revision_duration_months} month(s)). The loan awaits your final approval.`,
              userName: admin.name,
              messageType: 'loan_counter_accepted'
            }
          });
        }
      }

      toast({ title: 'Revised terms signed', description: 'Your loan now awaits final approval by management' });
      setRevisionLoan(null);
      fetchLoans();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeclineRevision = async (loan: any) => {
    const reason = window.prompt('Why are you declining the revised terms?') || '';
    if (!reason.trim()) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.from('loans').update({
        status: 'pending_admin',
        revision_declined_reason: reason.trim(),
        revision_signed_at: null,
        revision_signature: null,
      } as any).eq('id', loan.id);
      if (error) throw error;
      toast({ title: 'Revision declined', description: 'Management has been notified to review again' });
      setRevisionLoan(null);
      fetchLoans();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };


  const printLoanStatement = async (rawLoan: any) => {
    const loan = escapeStrings(rawLoan || {});
    // Fetch repayment installments for this loan
    const { data: repayments } = await supabase
      .from('loan_repayments')
      .select('*')
      .eq('loan_id', loan.id)
      .order('due_date', { ascending: true });

    // Fetch loan-related ledger entries
    const { data: userId } = await supabase.rpc('get_unified_user_id', { input_email: loan.employee_email });
    const { data: ledgerEntries } = await supabase
      .from('ledger_entries')
      .select('*')
      .eq('user_id', userId || '')
      .or(`reference.ilike.%${loan.id}%,reference.ilike.%LOAN%`)
      .order('created_at', { ascending: true });

    const isWeekly = loan.repayment_frequency === 'weekly';
    const totalPaid = (repayments || []).reduce((s: number, r: any) => s + (r.amount_paid || 0), 0);
    const paidInstallments = (repayments || []).filter((r: any) => r.status === 'paid').length;
    const overdueInstallments = (repayments || []).filter((r: any) => r.status === 'overdue').length;
    const pendingInstallments = (repayments || []).filter((r: any) => r.status === 'pending').length;

    // Build installment rows
    const installmentRows = (repayments || []).map((r: any) => `
      <tr>
        <td style="padding:5px 8px;border:1px solid #ddd;text-align:center;font-size:11px">${r.installment_number}</td>
        <td style="padding:5px 8px;border:1px solid #ddd;font-size:11px">${new Date(r.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
        <td style="padding:5px 8px;border:1px solid #ddd;text-align:right;font-size:11px">${(r.amount_due || 0).toLocaleString()}</td>
        <td style="padding:5px 8px;border:1px solid #ddd;text-align:right;font-size:11px">${(r.amount_paid || 0).toLocaleString()}</td>
        <td style="padding:5px 8px;border:1px solid #ddd;text-align:right;font-size:11px">${(r.penalty_applied || 0).toLocaleString()}</td>
        <td style="padding:5px 8px;border:1px solid #ddd;font-size:11px">${r.deducted_from || '—'}</td>
        <td style="padding:5px 8px;border:1px solid #ddd;text-align:center;font-size:11px">
          <span style="color:${r.status === 'paid' ? '#16a34a' : r.status === 'overdue' ? '#dc2626' : '#666'};font-weight:600">${r.status.toUpperCase()}</span>
        </td>
        <td style="padding:5px 8px;border:1px solid #ddd;font-size:11px">${r.paid_date ? new Date(r.paid_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—'}</td>
      </tr>
    `).join('');

    // Build transaction history rows (loan-related ledger entries)
    const loanLedger = (ledgerEntries || []).filter((e: any) => 
      e.reference?.includes(loan.id) || 
      e.reference?.includes('LOAN')
    );
    const txRows = loanLedger.map((e: any) => {
      const meta = typeof e.metadata === 'string' ? JSON.parse(e.metadata) : e.metadata || {};
      let description = meta.description || e.entry_type?.replace(/_/g, ' ');
      if (e.entry_type === 'LOAN_DISBURSEMENT') description = '💰 Loan Disbursement to Wallet';
      else if (e.entry_type === 'LOAN_REPAYMENT') description = '📱 Repayment via MoMo';
      else if (e.reference?.includes('LOAN-REPAY') && e.entry_type === 'WITHDRAWAL') description = '🏦 Auto Recovery (Wallet)';
      else if (e.reference?.includes('LOAN-REPAY-SALARY')) description = '🏦 Auto Recovery (Salary)';
      else if (e.reference?.includes('LOAN-GUARANTOR')) {
        const meta = e.metadata ? (typeof e.metadata === 'string' ? JSON.parse(e.metadata) : e.metadata) : null;
        const borrowerName = meta?.description?.match(/for (.+?)['']s loan/)?.[1] || meta?.borrower || 'borrower';
        description = `Loan Recovery for ${borrowerName}`;
      }
      return `
        <tr>
          <td style="padding:4px 8px;border:1px solid #eee;font-size:11px">${new Date(e.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
          <td style="padding:4px 8px;border:1px solid #eee;font-size:11px">${escapeHtml(description)}</td>
          <td style="padding:4px 8px;border:1px solid #eee;font-size:11px">${escapeHtml(e.reference || '—')}</td>
          <td style="padding:4px 8px;border:1px solid #eee;text-align:right;font-size:11px;color:${e.amount >= 0 ? '#16a34a' : '#dc2626'};font-weight:600">
            ${e.amount >= 0 ? '+' : ''}${Number(e.amount).toLocaleString()}
          </td>
        </tr>
      `;
    }).join('');

    const progress = loan.total_repayable ? Math.round((totalPaid / loan.total_repayable) * 100) : 0;

    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`<html><head><title>Loan Statement - ${loan.employee_name}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 20px; color: #1a1a1a; font-size: 12px; line-height: 1.4; }
      .header { text-align: center; border-bottom: 2px solid #1a365d; padding-bottom: 12px; margin-bottom: 16px; }
      .header h1 { font-size: 18px; color: #1a365d; margin: 0 0 2px; text-transform: uppercase; }
      .header h2 { font-size: 13px; color: #555; margin: 0; font-weight: normal; }
      .header .date { font-size: 10px; color: #999; margin-top: 4px; }
      .section { margin-bottom: 16px; break-inside: avoid; }
      .section-title { font-size: 13px; font-weight: bold; padding: 5px 8px; background: #f0f4ff; border-left: 3px solid #1a365d; margin-bottom: 8px; }
      .grid { display: grid; gap: 4px 20px; font-size: 12px; }
      .grid-2 { grid-template-columns: 1fr 1fr; }
      .grid-3 { grid-template-columns: 1fr 1fr 1fr; }
      .grid .label { color: #666; font-size: 10px; }
      .grid .value { font-weight: 600; margin-bottom: 4px; }
      table { width: 100%; border-collapse: collapse; margin: 6px 0; }
      th { background: #f3f3f3; padding: 6px 8px; border: 1px solid #ddd; text-align: left; font-weight: 600; font-size: 10px; }
      .amount { text-align: right; }
      .progress-bar { height: 14px; background: #e5e7eb; border-radius: 7px; overflow: hidden; margin: 8px 0; }
      .progress-fill { height: 100%; background: #1a365d; border-radius: 7px; }
      .summary-box { background: #f8f9fa; border: 1px solid #ddd; border-radius: 6px; padding: 12px; margin: 12px 0; }
      .summary-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 12px; }
      .summary-row.total { border-top: 2px solid #333; margin-top: 6px; padding-top: 8px; font-weight: bold; font-size: 13px; }
      .status-badges { display: flex; gap: 12px; margin: 8px 0; }
      .status-badge { padding: 4px 10px; border-radius: 4px; font-size: 11px; font-weight: 600; }
      .badge-paid { background: #dcfce7; color: #166534; }
      .badge-pending { background: #f3f4f6; color: #374151; }
      .badge-overdue { background: #fef2f2; color: #991b1b; }
      .footer { text-align: center; font-size: 9px; color: #999; border-top: 1px solid #ddd; padding-top: 8px; margin-top: 20px; }
      .penalty-note { background: #fff3cd; border: 1px solid #ffc107; padding: 8px; border-radius: 4px; font-size: 11px; margin-top: 10px; }
      @media print { body { padding: 10px; } }
    </style></head><body>
      <div class="header">
        <h1>GREAT AGRO COFFEE</h1>
        <p style="font-size:12px;font-weight:bold;color:#1a5632;margin:2px 0;">A Member of YEDA Coffee Company Limited</p>
        <p style="font-size:11px;color:#666;margin:2px 0;">P.O Box 431420, Kasese, Uganda</p>
        <h2>Loan Account Statement</h2>
        <div class="date">Statement Date: ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
      </div>

      <div class="section">
        <div class="section-title">📋 Loan Details</div>
        <div class="grid grid-3">
          <div><div class="label">Borrower</div><div class="value">${loan.employee_name}</div></div>
          <div><div class="label">Employee ID</div><div class="value">${escapeHtml(employee?.employee_id || '—')}</div></div>
          <div><div class="label">Loan Type</div><div class="value">${loan.loan_type === 'long_term' ? 'Long-Term' : 'Quick'} Loan</div></div>
          <div><div class="label">Status</div><div class="value" style="color:${loan.status === 'active' ? '#16a34a' : loan.status === 'paid_off' ? '#1a365d' : '#dc2626'}">${loan.status.toUpperCase()}</div></div>
          <div><div class="label">Principal Amount</div><div class="value">UGX ${(loan.loan_amount || 0).toLocaleString()}</div></div>
          <div><div class="label">Interest Rate</div><div class="value">${isWeekly ? `${(loan.daily_interest_rate || 0).toFixed(3)}%/day (${loan.interest_rate}%/mo)` : `${loan.interest_rate}%/month`}</div></div>
          <div><div class="label">Duration</div><div class="value">${loan.duration_months} month(s) / ${loan.total_weeks || '—'} weeks</div></div>
          <div><div class="label">Disbursement Date</div><div class="value">${loan.disbursed_at ? new Date(loan.disbursed_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : new Date(loan.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</div></div>
          <div><div class="label">Guarantor</div><div class="value">${loan.guarantor_name || '—'}</div></div>
          <div><div class="label">${isWeekly ? 'Weekly' : 'Monthly'} Installment</div><div class="value">UGX ${(loan.monthly_installment || 0).toLocaleString()}</div></div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">💰 Payment Summary</div>
        <div class="summary-box">
          <div class="summary-row"><span>Total Repayable (Principal + Interest)</span><span>UGX ${(loan.total_repayable || 0).toLocaleString()}</span></div>
          <div class="summary-row"><span>Penalties Applied</span><span style="color:#dc2626">UGX ${(loan.penalty_amount || 0).toLocaleString()}</span></div>
          <div class="summary-row"><span>Total Amount Due</span><span>UGX ${((loan.total_repayable || 0) + (loan.penalty_amount || 0)).toLocaleString()}</span></div>
          <div class="summary-row"><span>Total Paid to Date</span><span style="color:#16a34a">UGX ${totalPaid.toLocaleString()}</span></div>
          <div class="summary-row total"><span>Outstanding Balance</span><span style="color:#dc2626">UGX ${(loan.remaining_balance || 0).toLocaleString()}</span></div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin:8px 0">
          <span style="font-size:11px;color:#666">Repayment Progress:</span>
          <div class="progress-bar" style="flex:1"><div class="progress-fill" style="width:${progress}%"></div></div>
          <span style="font-size:11px;font-weight:600">${progress}%</span>
        </div>
        <div class="status-badges">
          <span class="status-badge badge-paid">✅ Paid: ${paidInstallments}</span>
          <span class="status-badge badge-pending">⏳ Pending: ${pendingInstallments}</span>
          <span class="status-badge badge-overdue">⚠️ Overdue: ${overdueInstallments}</span>
        </div>
      </div>

      <div class="section">
        <div class="section-title">📅 Installment Schedule</div>
        <table>
          <thead><tr>
            <th style="text-align:center">#</th><th>Due Date</th><th class="amount">Due (UGX)</th><th class="amount">Paid (UGX)</th><th class="amount">Penalty</th><th>Source</th><th style="text-align:center">Status</th><th>Paid Date</th>
          </tr></thead>
          <tbody>${installmentRows || '<tr><td colspan="8" style="text-align:center;padding:12px;color:#999">No installments recorded yet</td></tr>'}</tbody>
        </table>
      </div>

      ${txRows ? `
      <div class="section" style="page-break-before:auto">
        <div class="section-title">📊 Transaction History</div>
        <table>
          <thead><tr><th>Date</th><th>Description</th><th>Reference</th><th class="amount">Amount (UGX)</th></tr></thead>
          <tbody>${txRows}</tbody>
        </table>
      </div>` : ''}

      <div class="penalty-note">
        <strong>⚠ Terms & Conditions:</strong> Late payments incur a 20% penalty per overdue week (max 2 weeks / 40%). 
        Recovery order: Wallet → Salary → Guarantors (shared equally between them). Missed installments block new loan requests.
        ${loan.loan_type === 'long_term' ? '<br/><strong>💡 Early Repayment:</strong> Long-term loans charge interest daily. Pay early via MoMo to save on interest.' : ''}
      </div>

      <div class="footer">
        This is a system-generated loan statement for ${loan.employee_name}. All amounts in Uganda Shillings (UGX).<br/>
        GREAT AGRO COFFEE — A Member of YEDA Coffee Company Limited — P.O Box 431420, Kasese, Uganda — Loan Management System — ${new Date().getFullYear()}
      </div>
    </body></html>`);
    win.document.close();
    win.print();
  };

  const getStatusBadge = (status: string) => {
    const map: Record<string, { variant: 'default' | 'secondary' | 'destructive' | 'outline'; label: string }> = {
      pending_guarantor: { variant: 'outline', label: 'Awaiting Guarantor' },
      pending_admin: { variant: 'secondary', label: 'Pending Admin' },
      approved: { variant: 'default', label: 'Approved' },
      active: { variant: 'default', label: 'Active' },
      completed: { variant: 'default', label: 'Completed' },
      rejected: { variant: 'destructive', label: 'Rejected' },
      defaulted: { variant: 'destructive', label: 'Defaulted' },
      guarantor_declined: { variant: 'destructive', label: 'Guarantor Declined' },
      counter_offered: { variant: 'secondary', label: 'Counter Offer' },
      revision_pending_signature: { variant: 'secondary', label: 'Awaiting Applicant Signature' },
      topped_up: { variant: 'outline', label: 'Topped Up' },
    };
    const s = map[status] || { variant: 'outline' as const, label: status };
    return <Badge variant={s.variant}>{s.label}</Badge>;
  };

  // Calculate loan limit - always 5x salary minus outstanding
  const getLoanLimit = (empEmail: string, empSalary: number, empAuthId?: string) => {
    const empLoans = (loans.length > 0 ? loans : myLoans).filter(l => l.employee_email === empEmail && ['active', 'pending_guarantor', 'pending_admin'].includes(l.status));
    const outstanding = empLoans.reduce((s: number, l: any) => s + (l.remaining_balance || l.loan_amount || 0), 0);
    const activeCount = empLoans.length;
    const walletBal = empAuthId ? (walletBalances[empAuthId] || 0) : 0;

    const maxFromSalary = empSalary * 2;
    const availableLimit = Math.max(0, maxFromSalary - outstanding);
    return { salary: empSalary, maxFromSalary, outstanding, activeCount, walletBal, availableLimit };
  };

  const myLimitBase = employee ? getLoanLimit(employee.email, employee.salary || 0, employee.authUserId) : null;
  // Show the same spendable figure as the header/wallet page (available balance,
  // i.e. gross ledger minus pending withdrawals & locked funds) so the two never disagree.
  const myLimit = myLimitBase ? { ...myLimitBase, walletBal: myWalletBalance } : null;

  const { monthlyRate: previewRate, dailyRate: previewDailyRate, interest: previewInterest, total: previewTotal, weekly: previewWeekly, totalWeeks: previewTotalWeeks, totalDays: previewTotalDays } = calculateLoanDetails();

  const LoanLayout = approvalDesk ? React.Fragment : DashboardLayout;
  const layoutProps = approvalDesk ? {} : { title: "Quick Loans", subtitle: "Borrow and manage short-term loans" };

  return (
    <LoanLayout {...layoutProps}>
      <div className="space-y-6">
          {!approvalDesk && <>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-foreground">Quick Loans</h1>
              <p className="text-muted-foreground">Borrow and manage short-term loans</p>
            </div>
            <div className="flex gap-2">
              {isAdmin() && <LoanAdvertDialog />}
            <Dialog open={showRequestDialog} onOpenChange={setShowRequestDialog}>
              <DialogTrigger asChild>
                <Button><Banknote className="mr-2 h-4 w-4" /> Request Loan</Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Request a Quick Loan</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label>Loan Amount (UGX)</Label>
                    <Input type="number" value={loanAmount} onChange={e => setLoanAmount(e.target.value)} placeholder="e.g. 500000" />
                    {loanType === 'pure_salary' ? (
                      <p className="text-xs text-muted-foreground mt-1">
                        Max: UGX {(Math.floor((employee?.salary || 0) * 0.5) * (parseInt(durationMonths) || 1)).toLocaleString()} (50% of salary × {parseInt(durationMonths) || 1} month{(parseInt(durationMonths) || 1) > 1 ? 's' : ''})
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground mt-1">
                        Max: UGX {(myLimit?.availableLimit || (employee?.salary || 0) * 5).toLocaleString()} (5x salary)
                        {LOAN_TYPE_CONFIG[loanType].minAmount ? ` • Min: UGX ${LOAN_TYPE_CONFIG[loanType].minAmount!.toLocaleString()}` : ''}
                      </p>

                    )}
                  </div>
                  <div>
                    <Label>Loan Type</Label>
                    <Select value={loanType} onValueChange={(v) => {
                      const lt = v as LoanType;
                      setLoanType(lt);
                      setRepaymentFrequency(LOAN_TYPE_CONFIG[lt].frequencies[0]!);
                      const cap = LOAN_TYPE_CONFIG[lt].maxMonths;
                      if (cap && parseInt(durationMonths) > cap) setDurationMonths('');
                      if (getGuarantorsRequired(lt) < 2) setGuarantor2Id('');
                    }}>
                      <SelectTrigger><SelectValue placeholder="Select loan type" /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(LOAN_TYPE_CONFIG).map(([key, cfg]) => (
                          <SelectItem key={key} value={key}>{cfg.label} – {cfg.description}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {loanType === 'long_term' && (
                    <div>
                      <Label>Repayment Method</Label>
                      <Select value={repaymentFrequency} onValueChange={(v) => setRepaymentFrequency(v as RepaymentFrequency)}>
                        <SelectTrigger><SelectValue placeholder="Select repayment method" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="monthly">Monthly – Equal monthly installments</SelectItem>
                          <SelectItem value="bullet">Bullet – Pay everything at end (30% interest)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div>
                    <Label>Duration (Months)</Label>
                    <Select value={durationMonths} onValueChange={setDurationMonths}>
                      <SelectTrigger><SelectValue placeholder="Select duration" /></SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5, 6, 7, 8].filter(m => !LOAN_TYPE_CONFIG[loanType].maxMonths || m <= LOAN_TYPE_CONFIG[loanType].maxMonths!).map(m => {
                          const monthlyRate = LOAN_TYPE_CONFIG[loanType].monthlyRate;
                          const maxRate = LOAN_TYPE_CONFIG[loanType].maxRate;
                          const effectiveRate = Math.min(monthlyRate * m, maxRate);
                          return (
                            <SelectItem key={m} value={m.toString()}>
                              {m} month{m > 1 ? 's' : ''} – {monthlyRate}%/mo (total interest: {effectiveRate}%)
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                  {LOAN_TYPE_CONFIG[loanType].requiresGuarantor !== false ? (
                    <div className="space-y-3">
                      <div>
                        <Label>{getGuarantorsRequired(loanType) >= 2 ? 'Guarantor 1' : 'Select Guarantor'}</Label>
                        <Select value={guarantorId} onValueChange={setGuarantorId}>
                          <SelectTrigger><SelectValue placeholder="Choose a colleague" /></SelectTrigger>
                          <SelectContent>
                            {employees.filter(e => e.email !== employee?.email && e.id !== guarantor2Id).map(e => (
                              <SelectItem key={e.id} value={e.id}>{e.name} ({e.email})</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {getGuarantorsRequired(loanType) >= 2 && (
                        <div>
                          <Label>Guarantor 2</Label>
                          <Select value={guarantor2Id} onValueChange={setGuarantor2Id}>
                            <SelectTrigger><SelectValue placeholder="Choose a second colleague" /></SelectTrigger>
                            <SelectContent>
                              {employees.filter(e => e.email !== employee?.email && e.id !== guarantorId).map(e => (
                                <SelectItem key={e.id} value={e.id}>{e.name} ({e.email})</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-muted-foreground mt-1">
                            Both guarantors are assessed by the evaluation engine — their salary, wallet and existing guarantees set your final take-home. Both wallets can be debited if you miss a repayment.
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <Card className="border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20">
                      <CardContent className="p-3 text-xs text-emerald-900 dark:text-emerald-200">
                        <strong>No guarantor needed.</strong> Repaid automatically via salary — 50% of your monthly pay goes to the loan until cleared.
                        If approved mid-month, the remaining 50% of that month's salary is frozen and applied at month-end.
                      </CardContent>
                    </Card>
                  )}

                  {parseFloat(loanAmount) > 0 && durationMonths && (
                    <Card className="bg-muted/50">
                      <CardContent className="p-4 space-y-1 text-sm">
                        <div className="flex justify-between"><span>Principal:</span><span>UGX {parseFloat(loanAmount).toLocaleString()}</span></div>
                        <div className="flex justify-between"><span>Interest Rate:</span><span>{previewRate}%/month (max {LOAN_TYPE_CONFIG[loanType].maxRate}%)</span></div>
                        <div className="flex justify-between"><span>Duration:</span><span>{parseInt(durationMonths)} month(s)</span></div>
                        <div className="flex justify-between"><span>Repayment:</span><span>{repaymentFrequency === 'bullet' ? 'Bullet (lump sum at end)' : repaymentFrequency === 'monthly' ? `${parseInt(durationMonths)} monthly installments` : `${previewTotalWeeks} weekly installments`}</span></div>
                        <div className="flex justify-between"><span>Total Interest:</span><span>UGX {Math.ceil(previewInterest).toLocaleString()}</span></div>
                        <div className="flex justify-between font-semibold"><span>Total Repayable:</span><span>UGX {Math.ceil(previewTotal).toLocaleString()}</span></div>
                        <div className="flex justify-between font-semibold text-primary">
                          <span>{repaymentFrequency === 'bullet' ? 'Lump Sum Payment:' : repaymentFrequency === 'monthly' ? 'Monthly Installment:' : 'Weekly Installment:'}</span>
                          <span>UGX {Math.ceil(previewWeekly).toLocaleString()}</span>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Evaluation gate — mandatory before submission */}
                  {!evaluation ? (
                    <Card className="border-amber-300 bg-amber-50 dark:bg-amber-950/20">
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-start gap-2">
                          <FileText className="h-5 w-5 text-amber-600 mt-0.5" />
                          <div className="flex-1 text-sm">
                            <p className="font-semibold text-amber-900 dark:text-amber-200">Loan Evaluation Required</p>
                            <p className="text-xs text-amber-800 dark:text-amber-300 mt-1">
                              Mandatory before submitting any loan request. The engine analyzes your salary, repayment history, and outstanding loans to set your maximum limit (up to 3× salary) and recommend a verdict.
                            </p>
                            <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 mt-2">
                              Fee: UGX 10,000 — added to your loan principal on approval, or deducted from your wallet if denied.
                            </p>
                          </div>
                        </div>
                        <Button onClick={runEvaluation} disabled={evaluating} className="w-full" variant="default">
                          {evaluating ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Evaluating…</> : <><Shield className="mr-2 h-4 w-4" /> Run Loan Evaluation (UGX 10,000)</>}
                        </Button>
                      </CardContent>
                    </Card>
                  ) : (
                    <Card className={evaluation.decision === 'approve' ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20' : evaluation.decision === 'top_up' ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/20' : 'border-red-300 bg-red-50 dark:bg-red-950/20'}>
                      <CardContent className="p-4 space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            {evaluation.decision === 'approve' ? <CheckCircle className="h-5 w-5 text-emerald-600" /> : evaluation.decision === 'top_up' ? <AlertTriangle className="h-5 w-5 text-amber-600" /> : <XCircle className="h-5 w-5 text-red-600" />}
                            <span className="font-bold">
                              {evaluation.decision === 'approve' ? 'APPROVED' : evaluation.decision === 'top_up' ? 'TOP-UP RECOMMENDED' : 'DENIED'}
                            </span>
                          </div>
                          <Badge variant="outline">Risk: {evaluation.risk_score}/100</Badge>
                        </div>
                        <div className="flex justify-between"><span>Maximum Limit:</span><span className="font-semibold">UGX {Number(evaluation.max_limit).toLocaleString()}</span></div>
                        <div className="flex justify-between"><span>Recommended Amount:</span><span className="font-semibold">UGX {Number(evaluation.recommended_amount).toLocaleString()}</span></div>
                        <div className="flex justify-between"><span>Recommended Type:</span><span>{evaluation.recommended_loan_type === 'business' ? 'Employee Business' : evaluation.recommended_loan_type === 'long_term' ? 'Long-Term' : 'Quick'}</span></div>
                        {evaluation.history_summary?.account_transactions_6mo && (
                          <dl className="grid grid-cols-1 gap-2 border-t pt-2 text-xs sm:grid-cols-2">
                            <div><dt className="text-muted-foreground">Company joining date</dt><dd>{evaluation.history_summary.employment_join_date ? new Date(evaluation.history_summary.employment_join_date).toLocaleDateString() : 'Not verified'}</dd></div>
                            <div><dt className="text-muted-foreground">Completed employment months</dt><dd>{evaluation.history_summary.tenure_months}</dd></div>
                            <div><dt className="text-muted-foreground">Wallet transactions · last 6 months</dt><dd>{evaluation.history_summary.account_transactions_6mo.transaction_count}</dd></div>
                            <div><dt className="text-muted-foreground">Money received / taken out</dt><dd>UGX {Number(evaluation.history_summary.account_transactions_6mo.credits).toLocaleString()} / {Number(evaluation.history_summary.account_transactions_6mo.debits).toLocaleString()}</dd></div>
                          </dl>
                        )}
                        <p className="text-[11px] text-muted-foreground italic">
                          The recommended amount is a suggestion. You may request any amount up to your maximum limit of UGX {Number(evaluation.max_limit).toLocaleString()}.
                        </p>
                        <div className="text-xs text-muted-foreground border-t pt-2">
                          <strong>Factors:</strong>
                          <ul className="list-disc pl-4 mt-1">
                            {(evaluation.factors || []).map((f: string, i: number) => <li key={i}>{f}</li>)}
                          </ul>
                        </div>
                        <div className="flex gap-2 pt-2">
                          <Button size="sm" variant="outline" className="flex-1" onClick={printEvaluationReport}>
                            <Printer className="mr-2 h-3 w-3" /> Print Report
                          </Button>
                          <Button size="sm" variant="ghost" className="flex-1" onClick={() => setEvaluation(null)}>
                            Re-run
                          </Button>
                        </div>
                        {(evaluation.decision === 'deny' || Number(evaluation.max_limit || 0) < (parseFloat(loanAmount) || 0)) && (
                          <div className="border-t pt-3 mt-2">
                            <div className="text-xs text-amber-900 dark:text-amber-200 mb-2">
                              Not what you expected? You can appeal this decision — 3 admins will review and decide.
                            </div>
                            <Button size="sm" variant="secondary" className="w-full" onClick={() => setShowAppealDialog(true)}>
                              <Scale className="mr-2 h-3 w-3" /> Appeal to Admin
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  <Button
                    onClick={() => handleRequestLoan()}
                    disabled={submitting || !evaluation || evaluation.decision === 'deny'}
                    className="w-full"
                  >
                    {submitting
                      ? 'Submitting...'
                      : !evaluation
                        ? 'Run evaluation to enable submit'
                        : evaluation.decision === 'deny'
                          ? 'Loan Denied — cannot submit'
                          : 'Review Terms & Submit Application'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>

            <LoanTermsDialog
              open={!!signTermsLoan}
              onOpenChange={(o) => { if (!o) setSignTermsLoan(null); }}
              submitting={submitting}
              application={signTermsLoan && employee ? (() => {
                const l: any = signTermsLoan;
                const freq = l.repayment_frequency || 'monthly';
                const inst = Number(l.weekly_installment || l.monthly_installment || 0);
                const total = Number(l.total_repayable || 0);
                const principal = Number(l.loan_amount || 0);
                return {
                  loanTypeLabel: (LOAN_TYPE_CONFIG as any)[l.loan_type]?.label || 'Loan',
                  loanType: l.loan_type || 'quick',
                  requestedAmount: Number(l.original_loan_amount || principal),
                  evaluationFee: 0,
                  principal,
                  monthlyRate: Number(l.interest_rate || 0),
                  dailyRate: Number(l.daily_interest_rate || 0),
                  maxRate: (LOAN_TYPE_CONFIG as any)[l.loan_type]?.maxRate || 0,
                  durationMonths: Number(l.duration_months || 0),
                  frequency: freq === 'bullet' ? 'Bullet (one final payment)' : freq === 'weekly' ? 'Weekly' : 'Monthly',
                  numInstallments: inst > 0 ? Math.ceil(total / inst) : 1,
                  installmentAmount: inst,
                  totalInterest: Math.max(0, total - principal),
                  totalRepayable: total,
                  firstRepaymentDate: getFirstRepaymentDate(new Date(), freq as RepaymentFrequency).toLocaleDateString(),
                  borrowerName: employee.name,
                  borrowerEmail: employee.email,
                  borrowerPhone: (employee as any).phone || '',
                  borrowerPosition: (employee as any).position || '',
                  borrowerDepartment: (employee as any).department || '',
                  borrowerSalary: Number((employee as any).salary || 0),
                  guarantors: [l.guarantor_name ? { name: l.guarantor_name, email: l.guarantor_email, phone: l.guarantor_phone } : null, l.guarantor2_name ? { name: l.guarantor2_name, email: l.guarantor2_email, phone: l.guarantor2_phone } : null].filter(Boolean) as any,
                } as LoanTermsApplication;
              })() : null}
              onAccept={async (meta) => {
                if (!signTermsLoan) return;
                setSubmitting(true);
                try {
                  const { data, error } = await supabase.from('loans').update({
                    terms_accepted: true,
                    terms_accepted_at: meta.acceptedAt,
                    terms_version: meta.version,
                    terms_signature: meta.signature,
                  } as any).eq('id', signTermsLoan.id).eq('employee_email', employee?.email || '').select('id');
                  if (error) throw error;
                  if (!data || data.length === 0) throw new Error('Your signature could not be saved. Please try again.');
                  toast({ title: 'Terms signed', description: 'An Admin can now approve your loan.' });
                  setSignTermsLoan(null);
                  fetchLoans();
                } catch (err: any) {
                  toast({ title: 'Error', description: err.message || 'Could not save signature', variant: 'destructive' });
                } finally {
                  setSubmitting(false);
                }
              }}
            />

            <LoanTermsDialog
              open={showTermsDialog}
              onOpenChange={(o) => { setShowTermsDialog(o); if (!o) setTermsApplication(null); }}
              application={termsApplication}
              submitting={submitting}
              onAccept={(meta) => handleRequestLoan(meta)}
            />

            {evaluation && (
              <LoanAppealDialog
                open={showAppealDialog}
                onOpenChange={setShowAppealDialog}
                evaluation={evaluation}
                employee={employee}
                loanType={loanType}
                requestedAmount={parseFloat(loanAmount) || 0}
                requestedTerm={parseInt(durationMonths) || 0}
                guarantors={[employees.find(e => e.id === guarantorId), employees.find(e => e.id === guarantor2Id)].filter(Boolean)}
                guarantorsRequired={LOAN_TYPE_CONFIG[loanType].requiresGuarantor !== false ? Math.max(1, getGuarantorsRequired(loanType)) : 0}
              />
            )}

            {/* Early Repayment Dialog */}
            <Dialog open={showEarlyPayDialog} onOpenChange={(open) => { setShowEarlyPayDialog(open); if (!open) setSelectedLoanForPayment(null); }}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Early Loan Repayment</DialogTitle>
                </DialogHeader>
                {selectedLoanForPayment && (
                  <div className="space-y-4">
                    <Card className="bg-muted/50">
                      <CardContent className="p-4 space-y-1 text-sm">
                        <div className="flex justify-between"><span>Loan Amount:</span><span>UGX {selectedLoanForPayment.loan_amount?.toLocaleString()}</span></div>
                        <div className="flex justify-between"><span>Original Total:</span><span>UGX {selectedLoanForPayment.total_repayable?.toLocaleString()}</span></div>
                        {selectedLoanForPayment.start_date && (() => {
                          const ep = calculateEarlyPayoff(selectedLoanForPayment);
                          const dh = Math.max(1, Math.floor((Date.now() - new Date(selectedLoanForPayment.start_date).getTime()) / (1000 * 60 * 60 * 24)));
                          return (
                            <>
                              <div className="flex justify-between"><span>Days Held:</span><span>{dh} day(s)</span></div>
                              <div className="flex justify-between font-semibold text-primary"><span>Early Payoff (daily interest):</span><span>UGX {ep.toLocaleString()}</span></div>
                              <div className="mt-1 p-2 bg-accent/50 rounded text-xs">💡 Interest calculated daily – pay sooner, save more!</div>
                            </>
                          );
                        })()}
                      </CardContent>
                    </Card>
                    <div>
                      <Label>Payment Amount (UGX)</Label>
                      <Input type="number" value={earlyPayAmount} onChange={e => setEarlyPayAmount(e.target.value)} placeholder="Enter amount to pay" />
                      <p className="text-xs text-muted-foreground mt-1">Max: UGX {calculateEarlyPayoff(selectedLoanForPayment).toLocaleString()}</p>
                    </div>
                    <div>
                      <Label>Payment Method</Label>
                      <Select value={earlyPayMethod} onValueChange={setEarlyPayMethod}>
                        <SelectTrigger><SelectValue placeholder="How are you paying?" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="cash">Cash (handed to finance)</SelectItem>
                          <SelectItem value="bank_deposit">Bank Deposit</SelectItem>
                          <SelectItem value="mobile_money">Mobile Money</SelectItem>
                          <SelectItem value="wallet">Deduct from Wallet Balance</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Notes / Reference (optional)</Label>
                      <Textarea value={earlyPayNotes} onChange={e => setEarlyPayNotes(e.target.value)} placeholder="e.g. Bank deposit ref, receipt number..." rows={2} />
                    </div>
                    <Button onClick={handleEarlyRepayment} disabled={submitting} className="w-full">
                      {submitting ? 'Processing...' : `Pay UGX ${(parseFloat(earlyPayAmount) || 0).toLocaleString()}`}
                    </Button>
                  </div>
                )}
              </DialogContent>
            </Dialog>

            {/* Mobile Money Repayment Dialog */}
            <Dialog open={showMomoRepayDialog} onOpenChange={(open) => { setShowMomoRepayDialog(open); if (!open) { setMomoRepayLoan(null); setMomoRepayStatus('idle'); } }}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2"><Phone className="h-5 w-5" /> Repay Loan via Mobile Money</DialogTitle>
                </DialogHeader>
                {momoRepayLoan && (
                  <div className="space-y-4">
                    <Card className="bg-muted/50">
                      <CardContent className="p-4 space-y-1 text-sm">
                        <div className="flex justify-between"><span>Loan Amount:</span><span>UGX {momoRepayLoan.loan_amount?.toLocaleString()}</span></div>
                        <div className="flex justify-between"><span>Total Repayable:</span><span>UGX {momoRepayLoan.total_repayable?.toLocaleString()}</span></div>
                        <div className="flex justify-between font-semibold text-primary"><span>Remaining Balance:</span><span>UGX {momoRepayLoan.remaining_balance?.toLocaleString()}</span></div>
                        {momoRepayLoan.start_date && (() => {
                          const earlyPayoff = calculateEarlyPayoff(momoRepayLoan);
                          const daysHeld = Math.max(1, Math.floor((Date.now() - new Date(momoRepayLoan.start_date).getTime()) / (1000 * 60 * 60 * 24)));
                          const monthlyRate = LOAN_TYPE_CONFIG[(momoRepayLoan.loan_type || 'quick') as LoanType]?.monthlyRate || 10;
                          const dailyRate = monthlyRate / 30 / 100;
                          const interestForDays = Math.ceil(momoRepayLoan.loan_amount * dailyRate * daysHeld);
                          return (
                            <div className="mt-2 p-2 bg-accent/50 rounded text-xs">
                              <strong>💡 Daily interest:</strong> {(dailyRate * 100).toFixed(3)}%/day
                              <div className="mt-1">Days held: {daysHeld} | Interest so far: UGX {interestForDays.toLocaleString()} | <strong>Early payoff: UGX {earlyPayoff.toLocaleString()}</strong></div>
                            </div>
                          );
                        })()}
                      </CardContent>
                    </Card>
                    <div>
                      <Label>Phone Number (Mobile Money)</Label>
                      <Input value={momoRepayPhone} onChange={e => setMomoRepayPhone(e.target.value)} placeholder="e.g. 0701234567" />
                      <p className="text-xs text-muted-foreground mt-1">You'll receive a payment prompt on this number</p>
                    </div>
                    <div>
                      <Label>Amount to Pay (UGX)</Label>
                      <Input type="number" value={momoRepayAmount} onChange={e => setMomoRepayAmount(e.target.value)} placeholder="Enter amount" />
                      <p className="text-xs text-muted-foreground mt-1">Max: UGX {momoRepayLoan.remaining_balance?.toLocaleString()}</p>
                    </div>

                    {momoRepayStatus === 'success' && (
                      <div className="p-3 bg-green-50 dark:bg-green-950/20 border border-green-300 dark:border-green-700 rounded text-sm text-green-800 dark:text-green-300 flex items-center gap-2">
                        <CheckCircle className="h-5 w-5" /> Request recorded. Your balance updates once the payment is confirmed.
                      </div>
                    )}
                    {momoRepayStatus === 'failed' && (
                      <div className="p-3 bg-destructive/10 border border-destructive/30 rounded text-sm text-destructive flex items-center gap-2">
                        <XCircle className="h-5 w-5" /> Payment failed. Please try again.
                      </div>
                    )}

                    <Button onClick={handleMomoRepayment} disabled={momoRepayLoading || momoRepayStatus === 'success'} className="w-full">
                      {momoRepayLoading ? (
                        <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Collecting payment...</>
                      ) : momoRepayStatus === 'success' ? (
                        <><CheckCircle className="mr-2 h-4 w-4" /> Payment Complete</>
                      ) : (
                        <><Phone className="mr-2 h-4 w-4" /> Collect UGX {(parseFloat(momoRepayAmount) || 0).toLocaleString()} via MoMo</>
                      )}
                    </Button>
                  </div>
                )}
              </DialogContent>
            </Dialog>

            {/* Wallet Repayment Dialog */}
            <Dialog open={showWalletRepayDialog} onOpenChange={(open) => { setShowWalletRepayDialog(open); if (!open) { setWalletRepayLoan(null); setOdConfirmed(false); } }}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" /> Repay Loan from Wallet</DialogTitle>
                </DialogHeader>
                {walletRepayLoan && (() => {
                  const earlyPayoff = calculateEarlyPayoff(walletRepayLoan);
                  const daysHeld = Math.max(1, Math.floor((Date.now() - new Date(walletRepayLoan.start_date || Date.now()).getTime()) / (1000 * 60 * 60 * 24)));
                  const monthlyRate = LOAN_TYPE_CONFIG[(walletRepayLoan.loan_type || 'quick') as LoanType]?.monthlyRate || 10;
                  const dailyRate = monthlyRate / 30 / 100;
                  const interestForDays = Math.ceil(walletRepayLoan.loan_amount * dailyRate * daysHeld);
                  return (
                    <div className="space-y-4">
                      <Card className="bg-muted/50">
                        <CardContent className="p-4 space-y-1 text-sm">
                          <div className="flex justify-between"><span>Loan Amount:</span><span>UGX {walletRepayLoan.loan_amount?.toLocaleString()}</span></div>
                          <div className="flex justify-between"><span>Original Total:</span><span>UGX {walletRepayLoan.total_repayable?.toLocaleString()}</span></div>
                          <div className="flex justify-between"><span>Days Held:</span><span>{daysHeld} day(s)</span></div>
                          <div className="flex justify-between"><span>Daily Interest ({(dailyRate * 100).toFixed(3)}%/day):</span><span>UGX {interestForDays.toLocaleString()}</span></div>
                          <div className="flex justify-between font-semibold text-primary"><span>Early Payoff Amount:</span><span>UGX {earlyPayoff.toLocaleString()}</span></div>
                          <div className="mt-2 p-2 bg-accent/50 rounded text-xs">
                            💡 Interest is calculated daily. Pay sooner = pay less interest!
                          </div>
                        </CardContent>
                      </Card>
                      <div className="p-3 bg-muted rounded-lg text-sm flex justify-between">
                        <span>Your Wallet Balance:</span>
                        <span className="font-semibold">UGX {myWalletBalance.toLocaleString()}</span>
                      </div>
                      <div>
                        <Label>Amount to Pay (UGX)</Label>
                        <Input type="number" value={walletRepayAmount} onChange={e => setWalletRepayAmount(e.target.value)} placeholder="Enter amount" />
                        <p className="text-xs text-muted-foreground mt-1">
                          Max payable: UGX {Math.min(earlyPayoff, myWalletBalance).toLocaleString()}
                        </p>
                      </div>
                      <Button onClick={() => handleWalletRepayment()} disabled={walletRepayLoading || !walletRepayAmount} className="w-full">
                        {walletRepayLoading ? (
                          <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing...</>
                        ) : (
                          <><Wallet className="mr-2 h-4 w-4" /> Pay UGX {(parseFloat(walletRepayAmount) || 0).toLocaleString()} from Wallet</>
                        )}
                      </Button>
                    </div>
                  );
                })()}
              </DialogContent>
            </Dialog>

            {/* Overdraft Top-up Confirmation */}
            <AlertDialog open={showOdConfirm} onOpenChange={setShowOdConfirm}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-amber-600" /> Insufficient Wallet — Use Overdraft?
                  </AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="space-y-2 text-sm">
                      <p>Your wallet has <strong>UGX {Math.max(0, myWalletBalance).toLocaleString()}</strong>, but you're paying <strong>UGX {(parseFloat(walletRepayAmount) || 0).toLocaleString()}</strong>.</p>
                      <p>The shortfall of <strong>UGX {Math.max(0, (parseFloat(walletRepayAmount) || 0) - Math.max(0, myWalletBalance)).toLocaleString()}</strong> will be drawn from your <strong>overdraft</strong> and added to your outstanding balance.</p>
                      <p className="text-amber-700">An overdraft access fee of about <strong>UGX {Math.round(Math.max(0, (parseFloat(walletRepayAmount) || 0) - Math.max(0, myWalletBalance)) * 0.0275).toLocaleString()} (2.75%)</strong> will be charged now. What you owe on overdraft is then charged 1.2% per day, rising to 10% per day after 5 days, until cleared.</p>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel onClick={() => setOdConfirmed(false)}>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      setOdConfirmed(true);
                      setShowOdConfirm(false);
                      setTimeout(() => handleWalletRepayment(true), 0);
                    }}
                  >
                    Accept & Pay
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* Change Guarantor Dialog */}
            <Dialog open={showChangeGuarantorDialog} onOpenChange={(open) => { setShowChangeGuarantorDialog(open); if (!open) { setChangeGuarantorLoan(null); setNewGuarantorId(''); } }}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2"><Users className="h-5 w-5" /> Select New Guarantor</DialogTitle>
                </DialogHeader>
                {changeGuarantorLoan && (
                  <div className="space-y-4">
                    <Card className="bg-muted/50">
                      <CardContent className="p-4 space-y-1 text-sm">
                        <div className="flex justify-between"><span>Loan Amount:</span><span className="font-semibold">UGX {changeGuarantorLoan.loan_amount?.toLocaleString()}</span></div>
                        <div className="flex justify-between"><span>Duration:</span><span>{changeGuarantorLoan.duration_months} month(s)</span></div>
                        <div className="flex justify-between text-destructive"><span>Previous Guarantor:</span><span>{changeGuarantorLoan.guarantor_name} (declined)</span></div>
                      </CardContent>
                    </Card>
                    <div>
                      <Label>Select New Guarantor</Label>
                      <Select value={newGuarantorId} onValueChange={setNewGuarantorId}>
                        <SelectTrigger><SelectValue placeholder="Choose a colleague" /></SelectTrigger>
                        <SelectContent>
                          {employees.filter(e => e.email !== employee?.email && e.email !== changeGuarantorLoan.guarantor_email).map(e => (
                            <SelectItem key={e.id} value={e.id}>{e.name} ({e.email})</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground mt-1">The previous guarantor who declined is excluded</p>
                    </div>
                    <Button onClick={handleChangeGuarantor} disabled={submitting || !newGuarantorId} className="w-full">
                      {submitting ? 'Sending...' : 'Send Guarantor Request'}
                    </Button>
                  </div>
                )}
              </DialogContent>
            </Dialog>

            {/* Loan Modification Dialog */}
            <Dialog open={showModifyDialog} onOpenChange={(open) => { setShowModifyDialog(open); if (!open) { setModifyLoan(null); } }}>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2"><Edit className="h-5 w-5" /> Modify Loan Application</DialogTitle>
                </DialogHeader>
                {modifyLoan && (() => {
                  const amount = parseFloat(modifyAmount) || 0;
                  const months = parseInt(modifyDuration) || 1;
                  const monthlyRate = LOAN_TYPE_CONFIG[modifyType].monthlyRate;
                  const maxRate = LOAN_TYPE_CONFIG[modifyType].maxRate;
                  const interest = getCappedInterest(amount, monthlyRate, months, maxRate);
                  const totalRepayable = amount + interest;
                  const { totalWeeks } = getLoanSchedule(months);
                  const numInstallments = modifyFrequency === 'weekly' ? totalWeeks : modifyFrequency === 'bullet' ? 1 : months;
                  const installment = numInstallments > 0 ? Math.ceil(totalRepayable / numInstallments) : 0;

                  return (
                    <div className="space-y-4">
                      <Card className="bg-muted/50">
                        <CardContent className="p-3 text-xs space-y-1">
                          <div className="flex justify-between"><span>Original Amount:</span><span>UGX {modifyLoan.loan_amount?.toLocaleString()}</span></div>
                          <div className="flex justify-between"><span>Previous Guarantor:</span><span>{modifyLoan.guarantor_name}</span></div>
                          <div className="flex justify-between"><span>Current Status:</span><span className="capitalize">{modifyLoan.status?.replace(/_/g, ' ')}</span></div>
                        </CardContent>
                      </Card>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label>Loan Type</Label>
                          <Select value={modifyType} onValueChange={(v) => { setModifyType(v as LoanType); setModifyFrequency(LOAN_TYPE_CONFIG[v as LoanType].frequencies[0]!); }}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {Object.entries(LOAN_TYPE_CONFIG).map(([k, v]) => (
                                <SelectItem key={k} value={k}>{v.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label>Repayment Frequency</Label>
                          <Select value={modifyFrequency} onValueChange={(v) => setModifyFrequency(v as RepaymentFrequency)}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {LOAN_TYPE_CONFIG[modifyType].frequencies.map(f => (
                                <SelectItem key={f} value={f} className="capitalize">{f}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label>Loan Amount (UGX)</Label>
                          <Input type="number" value={modifyAmount} onChange={(e) => setModifyAmount(e.target.value)} placeholder="Enter amount" />
                        </div>
                        <div>
                          <Label>Duration (months)</Label>
                          <Input type="number" value={modifyDuration} onChange={(e) => setModifyDuration(e.target.value)} min="1" max="12" />
                        </div>
                      </div>

                      <div>
                        <Label>Select Guarantor</Label>
                        <Select value={modifyGuarantorId} onValueChange={setModifyGuarantorId}>
                          <SelectTrigger><SelectValue placeholder="Choose a colleague" /></SelectTrigger>
                          <SelectContent>
                            {employees.filter(e => e.email !== employee?.email).map(e => (
                              <SelectItem key={e.id} value={e.id}>{e.name} ({e.position})</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <Label>Purpose (optional)</Label>
                        <Textarea value={modifyPurpose} onChange={(e) => setModifyPurpose(e.target.value)} placeholder="Reason for the loan..." rows={2} />
                      </div>

                      <Card className="bg-primary/5 border-primary/20">
                        <CardContent className="p-3 text-sm space-y-1">
                          <div className="flex justify-between"><span>Principal:</span><span className="font-semibold">UGX {amount.toLocaleString()}</span></div>
                          <div className="flex justify-between"><span>Interest ({monthlyRate}% × {months}mo, max {maxRate}%):</span><span>UGX {interest.toLocaleString()}</span></div>
                          <div className="flex justify-between font-bold"><span>Total Repayable:</span><span>UGX {totalRepayable.toLocaleString()}</span></div>
                          <div className="flex justify-between text-muted-foreground"><span>Installment:</span><span>UGX {installment.toLocaleString()}/{modifyFrequency === 'weekly' ? 'wk' : modifyFrequency === 'bullet' ? 'end' : 'mo'}</span></div>
                        </CardContent>
                      </Card>

                      <Button onClick={handleModifyLoan} disabled={submitting || !modifyGuarantorId || !modifyAmount || !modifyDuration} className="w-full">
                        {submitting ? 'Updating...' : 'Submit Modified Loan'}
                      </Button>
                    </div>
                  );
                })()}
              </DialogContent>
            </Dialog>

            {/* Loan Top-Up Dialog */}
            <Dialog open={showTopUpDialog} onOpenChange={(open) => { setShowTopUpDialog(open); if (!open) { setTopUpLoan(null); setTopUpAmount(''); setTopUpGuarantorId(''); } }}>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2"><ArrowUpCircle className="h-5 w-5" /> Loan Top-Up</DialogTitle>
                </DialogHeader>
                {topUpLoan && (() => {
                  const additionalAmt = parseFloat(topUpAmount) || 0;
                  const newPrincipal = (topUpLoan.remaining_balance || 0) + additionalAmt;
                  const months = parseInt(topUpDuration) || topUpLoan.duration_months;
                  const monthlyRate = LOAN_TYPE_CONFIG[topUpType].monthlyRate;
                  const maxRate = LOAN_TYPE_CONFIG[topUpType].maxRate;
                  const interest = getCappedInterest(newPrincipal, monthlyRate, months, maxRate);
                  const newTotal = newPrincipal + interest;
                  const { totalWeeks } = getLoanSchedule(months);
                  const numInstallments = topUpFrequency === 'weekly' ? totalWeeks : topUpFrequency === 'bullet' ? 1 : months;
                  const installment = numInstallments > 0 ? Math.ceil(newTotal / numInstallments) : 0;

                  // Calculate available limit excluding the parent loan
                  const salary = employee?.salary || 0;
                  const maxLoan = salary * 5;
                  const otherOutstanding = myLoans
                    .filter(l => l.id !== topUpLoan.id && ['active', 'pending_guarantor', 'pending_admin'].includes(l.status))
                    .reduce((s: number, l: any) => s + (l.remaining_balance || l.loan_amount || 0), 0);
                  const availableLimit = Math.max(0, maxLoan - otherOutstanding);

                  return (
                    <div className="space-y-4">
                      <Card className="bg-muted/50">
                        <CardContent className="p-4 space-y-1 text-sm">
                          <div className="flex justify-between"><span className="text-muted-foreground">Current Loan Balance:</span><span className="font-semibold text-destructive">UGX {(topUpLoan.remaining_balance || 0).toLocaleString()}</span></div>
                          <div className="flex justify-between"><span className="text-muted-foreground">Original Amount:</span><span>UGX {topUpLoan.loan_amount?.toLocaleString()}</span></div>
                          <div className="flex justify-between"><span className="text-muted-foreground">Current Guarantor:</span><span>{topUpLoan.guarantor_name}</span></div>
                        </CardContent>
                      </Card>

                      <div>
                        <Label>Additional Amount (UGX)</Label>
                        <Input type="number" value={topUpAmount} onChange={e => setTopUpAmount(e.target.value)} placeholder="e.g. 200000" />
                        <p className="text-xs text-muted-foreground mt-1">Max additional: UGX {Math.max(0, availableLimit - (topUpLoan.remaining_balance || 0)).toLocaleString()}</p>
                      </div>

                      <div>
                        <Label>Loan Type</Label>
                        <Select value={topUpType} onValueChange={(v) => {
                          const lt = v as LoanType;
                          setTopUpType(lt);
                          setTopUpFrequency(LOAN_TYPE_CONFIG[lt].frequencies[0]!);
                        }}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {Object.entries(LOAN_TYPE_CONFIG).map(([key, cfg]) => (
                              <SelectItem key={key} value={key}>{cfg.label} – {cfg.description}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <Label>Duration (months)</Label>
                        <Input type="number" value={topUpDuration} onChange={e => setTopUpDuration(e.target.value)} placeholder="e.g. 2" min="1" max="12" />
                      </div>

                      {topUpType === 'long_term' && (
                        <div>
                          <Label>Repayment Method</Label>
                          <Select value={topUpFrequency} onValueChange={(v) => setTopUpFrequency(v as RepaymentFrequency)}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="monthly">Monthly</SelectItem>
                              <SelectItem value="bullet">Bullet (lump sum at end)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      <div>
                        <Label>Select Guarantor</Label>
                        <Select value={topUpGuarantorId} onValueChange={setTopUpGuarantorId}>
                          <SelectTrigger><SelectValue placeholder="Choose a guarantor" /></SelectTrigger>
                          <SelectContent>
                            {employees.filter(e => e.email !== employee?.email).map(e => (
                              <SelectItem key={e.id} value={e.id}>{e.name} ({e.department})</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {additionalAmt > 0 && (
                        <Card className="border-primary/30 bg-primary/5">
                          <CardContent className="p-4 space-y-1 text-sm">
                            <div className="text-xs font-semibold text-primary mb-2">Top-Up Summary</div>
                            <div className="flex justify-between"><span>Existing Balance:</span><span>UGX {(topUpLoan.remaining_balance || 0).toLocaleString()}</span></div>
                            <div className="flex justify-between"><span>Additional Amount:</span><span>+ UGX {additionalAmt.toLocaleString()}</span></div>
                            <div className="flex justify-between font-semibold border-t pt-1"><span>New Principal:</span><span>UGX {newPrincipal.toLocaleString()}</span></div>
                            <div className="flex justify-between"><span>Interest ({monthlyRate}%/mo × {months}mo):</span><span>UGX {Math.ceil(interest).toLocaleString()}</span></div>
                            <div className="flex justify-between font-bold text-primary border-t pt-1"><span>New Total Repayable:</span><span>UGX {Math.ceil(newTotal).toLocaleString()}</span></div>
                            <div className="flex justify-between text-muted-foreground"><span>{topUpFrequency === 'weekly' ? 'Weekly' : topUpFrequency === 'bullet' ? 'Bullet' : 'Monthly'} Installment:</span><span>UGX {installment.toLocaleString()}</span></div>
                          </CardContent>
                        </Card>
                      )}

                      <Button onClick={handleLoanTopUp} disabled={submitting || !topUpAmount || !topUpGuarantorId || !topUpDuration} className="w-full">
                        {submitting ? 'Submitting...' : 'Submit Top-Up Request'}
                      </Button>
                    </div>
                  );
                })()}
              </DialogContent>
            </Dialog>

            {/* Counter Offer Dialog */}
            <Dialog open={showCounterOfferDialog} onOpenChange={(open) => { setShowCounterOfferDialog(open); if (!open) setCounterOfferLoan(null); }}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2"><Banknote className="h-5 w-5" /> Management Counter Offer</DialogTitle>
                </DialogHeader>
                {counterOfferLoan && (
                  <div className="space-y-4">
                    <Card className="bg-muted/50 border-primary/30">
                      <CardContent className="p-4 space-y-2 text-sm">
                        <div className="flex justify-between"><span className="text-muted-foreground">Your Request:</span><span className="line-through text-muted-foreground">UGX {(counterOfferLoan.original_loan_amount || counterOfferLoan.loan_amount)?.toLocaleString()}</span></div>
                        <div className="flex justify-between text-lg font-bold"><span>Offered Amount:</span><span className="text-primary">UGX {counterOfferLoan.counter_offer_amount?.toLocaleString()}</span></div>
                        <div className="flex justify-between"><span className="text-muted-foreground">Duration:</span><span>{counterOfferLoan.duration_months} month(s)</span></div>
                        {counterOfferLoan.counter_offer_comments && (
                          <div className="mt-2 p-3 bg-accent rounded-lg">
                            <p className="text-xs font-semibold text-muted-foreground mb-1">Management Comments:</p>
                            <p className="text-sm">{counterOfferLoan.counter_offer_comments}</p>
                          </div>
                        )}
                        <div className="text-xs text-muted-foreground mt-2">
                          Offered by {counterOfferLoan.counter_offer_by} on {counterOfferLoan.counter_offer_at ? new Date(counterOfferLoan.counter_offer_at).toLocaleDateString() : ''}
                        </div>
                      </CardContent>
                    </Card>
                    <div className="flex gap-3">
                      <Button className="flex-1" onClick={() => handleCounterOfferResponse(counterOfferLoan.id, true)} disabled={submitting}>
                        <CheckCircle className="mr-2 h-4 w-4" /> Accept Offer
                      </Button>
                      <Button variant="destructive" className="flex-1" onClick={() => handleCounterOfferResponse(counterOfferLoan.id, false)} disabled={submitting}>
                        <XCircle className="mr-2 h-4 w-4" /> Decline
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground text-center">Accepting will update your loan to the offered amount and send it for final approval.</p>
                  </div>
                )}
              </DialogContent>
            </Dialog>
            </div>
          </div>

          {/* Guarantor Approval Banner */}
          {pendingGuarantorLoan && (
            <Card className="border-yellow-500 bg-yellow-50 dark:bg-yellow-950/20">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-yellow-600 mt-0.5" />
                  <div className="flex-1 space-y-3">
                    <div>
                      <h3 className="font-semibold">Guarantor Request</h3>
                      <p className="text-sm text-muted-foreground">
                        <strong>{pendingGuarantorLoan.employee_name}</strong> wants you to guarantee a loan of{' '}
                        <strong>UGX {pendingGuarantorLoan.loan_amount?.toLocaleString()}</strong> for{' '}
                        {pendingGuarantorLoan.duration_months} month(s) ({pendingGuarantorLoan.repayment_frequency === 'weekly' ? 'weekly repayments' : 'monthly repayments'}). If they fail to repay, the amount will be deducted from your salary.
                      </p>
                    </div>
                    <div className="flex items-end gap-3">
                      <div className="flex-1">
                        <Label className="text-xs">Enter Approval Code (sent via SMS)</Label>
                        <Input value={guarantorCode} onChange={e => setGuarantorCode(e.target.value)} placeholder="6-digit code" />
                      </div>
                      <Button size="sm" onClick={() => handleGuarantorApproval(true)} disabled={submitting || !guarantorCode}>
                        <CheckCircle className="mr-1 h-4 w-4" /> Approve
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => handleGuarantorApproval(false)} disabled={submitting}>
                        <XCircle className="mr-1 h-4 w-4" /> Decline
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Counter Offer Banner */}
          {myLoans.filter(l => l.status === 'counter_offered').map(loan => (
            <Card key={loan.id} className="border-primary bg-primary/5">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <HandCoins className="h-6 w-6 text-primary mt-0.5" />
                  <div className="flex-1">
                    <h3 className="font-semibold text-foreground">Counter Offer from Management</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      You requested UGX {(loan.original_loan_amount || loan.loan_amount)?.toLocaleString()}, management offers <span className="font-bold text-primary">UGX {loan.counter_offer_amount?.toLocaleString()}</span>.
                      {loan.counter_offer_comments && <span className="block mt-1 italic">"{loan.counter_offer_comments}"</span>}
                    </p>
                    <div className="flex gap-2 mt-3">
                      <Button size="sm" onClick={() => { setCounterOfferLoan(loan); setShowCounterOfferDialog(true); }}>
                        <Eye className="mr-1 h-4 w-4" /> Review & Respond
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

          {/* Unsigned loan terms (e.g. top-ups) — borrower signature required */}
          {myLoans.filter(l => ['pending_guarantor', 'pending_admin'].includes(l.status) && !(l as any).terms_signature).map(loan => (
            <Card key={`sign-${loan.id}`} className="border-primary bg-primary/5">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <FileSignature className="h-6 w-6 text-primary mt-0.5" />
                  <div className="flex-1">
                    <h3 className="font-semibold text-foreground">{(loan as any).is_topup ? 'Loan top-up' : 'Loan'} — your signature is required</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Sign the loan terms for UGX {Number(loan.loan_amount || 0).toLocaleString()} (total repayable UGX {Number(loan.total_repayable || 0).toLocaleString()}) so an Admin can approve it.
                    </p>
                    <Button size="sm" className="mt-3" onClick={() => setSignTermsLoan(loan)}>
                      <Eye className="mr-1 h-4 w-4" /> Review & Sign Terms
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

          {/* Revised Terms — signature required */}
          {myLoans.filter(l => l.status === 'revision_pending_signature').map(loan => (
            <Card key={loan.id} className="border-primary bg-primary/5">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <FileSignature className="h-6 w-6 text-primary mt-0.5" />
                  <div className="flex-1">
                    <h3 className="font-semibold text-foreground">Revised loan terms — your signature is required</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Management revised your loan to <span className="font-bold text-primary">UGX {Number(loan.revision_amount || 0).toLocaleString()}</span> over {loan.revision_duration_months} month(s).
                      Total repayable UGX {Number(loan.revision_total_repayable || 0).toLocaleString()} ({loan.revision_frequency} installments of UGX {Number(loan.revision_installment || 0).toLocaleString()}).
                      {loan.revision_note && <span className="block mt-1 italic">"{loan.revision_note}"</span>}
                    </p>
                    <div className="flex gap-2 mt-3 flex-wrap">
                      <Button size="sm" onClick={() => setRevisionLoan(loan)}>
                        <Eye className="mr-1 h-4 w-4" /> Review & Sign Revised Terms
                      </Button>
                      <Button size="sm" variant="outline" disabled={submitting} onClick={() => handleDeclineRevision(loan)}>
                        Decline changes
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}


          {/* Guarantor Declined Banner */}
          {myLoans.filter(l => l.status === 'guarantor_declined').map(loan => (
            <Card key={loan.id} className="border-destructive/50 bg-destructive/5">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-6 w-6 text-destructive mt-0.5" />
                  <div className="flex-1">
                    <h3 className="font-semibold text-foreground">Guarantor Declined</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      {loan.guarantor_name} declined to guarantee your loan of UGX {loan.loan_amount?.toLocaleString()}. Please select a new guarantor.
                    </p>
                    <div className="flex gap-2 mt-3">
                      <Button size="sm" onClick={() => { setChangeGuarantorLoan(loan); setNewGuarantorId(''); setShowChangeGuarantorDialog(true); }}>
                        <Users className="mr-1 h-4 w-4" /> Select New Guarantor
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => {
                        setModifyLoan(loan);
                        setModifyAmount(String(loan.loan_amount || ''));
                        setModifyDuration(String(loan.duration_months || ''));
                        setModifyType((loan.loan_type || 'quick') as LoanType);
                        setModifyFrequency((loan.repayment_frequency || 'weekly') as RepaymentFrequency);
                        setModifyPurpose('');
                        setModifyGuarantorId('');
                        setShowModifyDialog(true);
                      }}>
                        <Edit className="mr-1 h-4 w-4" /> Modify Loan
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

          {/* Salary Advance Quick Card */}
          <Card className="border-orange-300 bg-orange-50 dark:bg-orange-950/20">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <HandCoins className="h-5 w-5 text-orange-600" /> Salary Advance
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              {myActiveAdvance ? (
                <>
                  <div className="text-sm space-y-1">
                    <p className="text-muted-foreground">
                      You already have an <strong>active salary advance</strong>. Only one salary advance is allowed at a time — clear it to request another.
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <span>Original: <strong>UGX {Number(myActiveAdvance.original_amount).toLocaleString()}</strong></span>
                      <span>Remaining: <strong className="text-orange-700">UGX {Number(myActiveAdvance.remaining_balance).toLocaleString()}</strong></span>
                    </div>
                  </div>
                  <Button
                    className="bg-orange-600 hover:bg-orange-700 text-white shrink-0"
                    onClick={() => { setAdvanceRepayAmount(String(myActiveAdvance.remaining_balance)); setAdvanceOdConfirmed(false); setShowAdvanceRepayDialog(true); }}
                  >
                    <Wallet className="mr-2 h-4 w-4" /> Repay Salary Advance
                  </Button>
                </>
              ) : pendingAdvanceRequest ? (
                <>
                  <p className="text-sm text-muted-foreground">
                    Your salary advance request of <strong>UGX {Number(pendingAdvanceRequest.amount).toLocaleString()}</strong> is <strong>pending approval</strong>. You can request another one only after this is resolved.
                  </p>
                  <Button disabled className="shrink-0">
                    <Clock className="mr-2 h-4 w-4" /> Awaiting Approval
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Need a quick advance on your salary? Borrow up to <strong>UGX 100,000</strong>.
                    Requires <strong>one admin approval</strong>. Once approved the amount is credited to your wallet and recovered from your next salary.
                    <span className="block mt-1 text-xs">Only <strong>one active advance at a time</strong>.</span>
                  </p>
                  <Button
                    className="bg-orange-600 hover:bg-orange-700 text-white shrink-0"
                    onClick={() => { setAdvanceAmount(''); setAdvanceReason(''); setShowAdvanceDialog(true); }}
                  >
                    <HandCoins className="mr-2 h-4 w-4" /> Request Salary Advance
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          <Dialog open={showAdvanceDialog} onOpenChange={setShowAdvanceDialog}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Request Salary Advance</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label>Amount (UGX)</Label>
                  <Input
                    type="number"
                    value={advanceAmount}
                    onChange={e => setAdvanceAmount(e.target.value)}
                    placeholder="e.g. 50000"
                    max={100000}
                  />
                  <p className="text-xs text-muted-foreground mt-1">Maximum: UGX 100,000</p>
                </div>
                <div>
                  <Label>Reason</Label>
                  <Input
                    value={advanceReason}
                    onChange={e => setAdvanceReason(e.target.value)}
                    placeholder="Briefly explain why you need the advance"
                  />
                </div>
                <Card className="bg-muted/50">
                  <CardContent className="p-3 text-xs text-muted-foreground space-y-1">
                    <div>• Requires one admin approval</div>
                    <div>• On approval, funds are credited directly to your wallet</div>
                    <div>• Recovered in full from your next salary payment</div>
                  </CardContent>
                </Card>
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setShowAdvanceDialog(false)} disabled={advanceSubmitting}>
                    Cancel
                  </Button>
                  <Button
                    className="flex-1"
                    disabled={advanceSubmitting || !employee}
                    onClick={async () => {
                      const amt = parseFloat(advanceAmount);
                      if (!amt || amt <= 0) {
                        toast({ title: 'Enter a valid amount', variant: 'destructive' });
                        return;
                      }
                      if (amt > 100000) {
                        toast({ title: 'Amount too high', description: 'Maximum salary advance is UGX 100,000.', variant: 'destructive' });
                        return;
                      }
                      if (!advanceReason.trim()) {
                        toast({ title: 'Reason required', description: 'Please briefly describe the reason for the advance.', variant: 'destructive' });
                        return;
                      }
                      try {
                        if (myActiveAdvance) {
                          toast({ title: 'Active advance exists', description: 'You already have an active salary advance. Clear it before requesting another.', variant: 'destructive' });
                          return;
                        }
                        if (pendingAdvanceRequest) {
                          toast({ title: 'Request pending', description: 'A salary advance request is already pending approval.', variant: 'destructive' });
                          return;
                        }
                        await createAdvanceApprovalRequest({
                          employee_email: employee!.email,
                          employee_name: employee!.name,
                          department: (employee as any)?.department || 'General',
                          position: (employee as any)?.position || (employee as any)?.role || 'Staff',
                          amount: amt,
                          minimum_payment: amt,
                          reason: advanceReason.trim(),
                          requested_by: employee!.email,
                          requested_by_name: employee!.name,
                        });
                        setShowAdvanceDialog(false);
                        fetchMyAdvance();
                      } catch (_e) { /* hook toasts */ }
                    }}
                  >
                    {advanceSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting...</> : 'Submit Request'}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {/* Repay Salary Advance Dialog */}
          <Dialog open={showAdvanceRepayDialog} onOpenChange={(open) => { setShowAdvanceRepayDialog(open); if (!open) { setAdvanceOdConfirmed(false); } }}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" /> Repay Salary Advance</DialogTitle>
              </DialogHeader>
              {myActiveAdvance && (
                <div className="space-y-4">
                  <Card className="bg-muted/50">
                    <CardContent className="p-4 space-y-1 text-sm">
                      <div className="flex justify-between"><span>Original Advance:</span><span>UGX {Number(myActiveAdvance.original_amount).toLocaleString()}</span></div>
                      <div className="flex justify-between font-semibold text-orange-700"><span>Outstanding:</span><span>UGX {Number(myActiveAdvance.remaining_balance).toLocaleString()}</span></div>
                    </CardContent>
                  </Card>
                  <div className="p-3 bg-muted rounded-lg text-sm flex justify-between">
                    <span>Your Wallet Balance:</span>
                    <span className="font-semibold">UGX {myWalletBalance.toLocaleString()}</span>
                  </div>
                  <div>
                    <Label>Amount to Pay (UGX)</Label>
                    <Input type="number" value={advanceRepayAmount} onChange={e => setAdvanceRepayAmount(e.target.value)} placeholder="Enter amount" />
                    <p className="text-xs text-muted-foreground mt-1">
                      Max payable: UGX {Number(myActiveAdvance.remaining_balance).toLocaleString()}. If your wallet is short, the difference will use your overdraft (with your approval).
                    </p>
                  </div>
                  <Button onClick={() => handleAdvanceRepayment()} disabled={advanceRepayLoading || !advanceRepayAmount} className="w-full">
                    {advanceRepayLoading ? (
                      <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing...</>
                    ) : (
                      <><Wallet className="mr-2 h-4 w-4" /> Pay UGX {(parseFloat(advanceRepayAmount) || 0).toLocaleString()} from Wallet</>
                    )}
                  </Button>
                </div>
              )}
            </DialogContent>
          </Dialog>

          {/* Overdraft Top-up Confirmation for Salary Advance */}
          <AlertDialog open={showAdvanceOdConfirm} onOpenChange={setShowAdvanceOdConfirm}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-amber-600" /> Insufficient Wallet — Use Overdraft?
                </AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-2 text-sm">
                    <p>Your wallet has <strong>UGX {Math.max(0, myWalletBalance).toLocaleString()}</strong>, but you're paying <strong>UGX {(parseFloat(advanceRepayAmount) || 0).toLocaleString()}</strong> toward your salary advance.</p>
                    <p>The shortfall of <strong>UGX {Math.max(0, (parseFloat(advanceRepayAmount) || 0) - Math.max(0, myWalletBalance)).toLocaleString()}</strong> will be drawn from your <strong>overdraft</strong> and added to your outstanding balance.</p>
                    <p className="text-amber-700">An overdraft access fee of about <strong>UGX {Math.round(Math.max(0, (parseFloat(advanceRepayAmount) || 0) - Math.max(0, myWalletBalance)) * 0.0275).toLocaleString()} (2.75%)</strong> will be charged now. What you owe on overdraft is then charged 1.2% per day, rising to 10% per day after 5 days, until cleared.</p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setAdvanceOdConfirmed(false)}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    setAdvanceOdConfirmed(true);
                    setShowAdvanceOdConfirm(false);
                    setTimeout(() => handleAdvanceRepayment(true), 0);
                  }}
                >
                  Accept & Pay
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {myLimit && (
            <Card className="border-primary/30 bg-primary/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Shield className="h-5 w-5" /> My Loan Eligibility
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Monthly Salary</p>
                    <p className="text-lg font-bold">UGX {myLimit.salary.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Wallet Balance (available)</p>
                    <p className="text-lg font-bold text-primary">UGX {Math.max(0, myLimit.walletBal).toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Outstanding Loans</p>
                    <p className="text-lg font-bold text-destructive">UGX {myLimit.outstanding.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Available to Borrow</p>
                    <p className="text-lg font-bold text-green-600">UGX {myLimit.availableLimit.toLocaleString()}</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  Active loans: {myLimit.activeCount}/3 • Limit: 5x salary minus outstanding
                </p>
              </CardContent>
            </Card>
          )}

          {/* Wallet & Loan Balance Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-green-500/30 bg-green-50/50 dark:bg-green-950/10">
              <CardContent className="p-5 flex items-center gap-4">
                <div className="h-12 w-12 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                  <Banknote className="h-6 w-6 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">My Wallet Balance</p>
                  <p className="text-2xl font-bold text-green-600">UGX {Math.max(0, myWalletBalance).toLocaleString()}</p>
                </div>
              </CardContent>
            </Card>
            <Card className="border-destructive/30 bg-destructive/5">
              <CardContent className="p-5 flex items-center gap-4">
                <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center">
                  <CreditCard className="h-6 w-6 text-destructive" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Loan Balance</p>
                  <p className="text-2xl font-bold text-destructive">UGX {myLoans.filter(l => l.status === 'active').reduce((s, l) => s + (l.remaining_balance || 0), 0).toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">{myLoans.filter(l => l.status === 'active').length} active loan(s)</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4 flex items-center gap-3">
                <Banknote className="h-8 w-8 text-primary" />
                <div>
                  <p className="text-sm text-muted-foreground">My Active Loans</p>
                  <p className="text-2xl font-bold">{myLoans.filter(l => l.status === 'active').length}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 flex items-center gap-3">
                <Clock className="h-8 w-8 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">Pending</p>
                  <p className="text-2xl font-bold">{myLoans.filter(l => ['pending_guarantor', 'pending_admin'].includes(l.status)).length}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 flex items-center gap-3">
                <Shield className="h-8 w-8 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">Total Borrowed</p>
                  <p className="text-2xl font-bold">UGX {myLoans.filter(l => ['active', 'completed'].includes(l.status)).reduce((s, l) => s + (l.loan_amount || 0), 0).toLocaleString()}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 flex items-center gap-3">
                <Users className="h-8 w-8 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">Outstanding</p>
                  <p className="text-2xl font-bold">UGX {myLoans.filter(l => l.status === 'active').reduce((s, l) => s + (l.remaining_balance || 0), 0).toLocaleString()}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          </>}
          {approvalDesk && isAdmin() && <AdminLoanQueue loans={loans} loading={loading} error={loanReadError} actorEmail={employee?.email!} onRefresh={fetchLoans} onReview={setReviewLoan} onDetails={setDetailsLoan} onTrack={setTrackLoan} />}
          {!approvalDesk && <Tabs defaultValue="my-loans" onValueChange={(val) => {
            if (val === 'employee-limits' && Object.keys(allAiLimits).length === 0 && !allAiLimitsLoading) {
              fetchAllAiLimits();
            }
          }}>
            <TabsList>
              <TabsTrigger value="my-loans">My Loans</TabsTrigger>
              {isAdmin() && <TabsTrigger value="all-loans">All Loans (Admin)</TabsTrigger>}
              {isAdmin() && <TabsTrigger value="loan-tracker">Loan Tracker</TabsTrigger>}
              {isAdmin() && <TabsTrigger value="employee-limits">Employee Limits</TabsTrigger>}
              {isAdmin() && <TabsTrigger value="appeals">Loan Appeals</TabsTrigger>}
              <TabsTrigger value="repayments">Repayment Schedule</TabsTrigger>
              <TabsTrigger value="guaranteed">Guaranteed Loans</TabsTrigger>
            </TabsList>

            <TabsContent value="my-loans">
              <Card>
                <CardHeader><CardTitle>My Loan History</CardTitle></CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Duration</TableHead>
                        <TableHead>Interest</TableHead>
                        <TableHead>Installment</TableHead>
                        <TableHead>Guarantor</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Remaining</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {myLoans.map(loan => (
                        <TableRow key={loan.id}>
                          <TableCell className="text-sm">
                            {new Date(loan.created_at).toLocaleDateString()}
                            {loan.loan_type === 'long_term' && <Badge variant="secondary" className="ml-1 text-[10px]">Long-term</Badge>}
                            {loan.is_topup && <Badge variant="outline" className="ml-1 text-[10px] border-primary text-primary">Top-Up</Badge>}
                          </TableCell>
                          <TableCell>UGX {loan.loan_amount?.toLocaleString()}</TableCell>
                          <TableCell>{loan.duration_months}mo {loan.repayment_frequency === 'weekly' ? `(${loan.total_weeks || '?'}wks)` : ''}</TableCell>
                          <TableCell>{loan.repayment_frequency === 'weekly' ? `${(loan.daily_interest_rate || 0).toFixed(2)}%/day` : `${loan.interest_rate}%`}</TableCell>
                          <TableCell>UGX {loan.monthly_installment?.toLocaleString()}{loan.repayment_frequency === 'weekly' ? '/wk' : '/mo'}</TableCell>
                          <TableCell className="text-sm">
                            <div>{loan.guarantor_name || '—'}{loan.guarantor_email && (loan.guarantor_declined ? <Badge variant="destructive" className="ml-1 text-[10px]">declined</Badge> : loan.guarantor_approved ? <Badge className="ml-1 text-[10px] bg-emerald-600 hover:bg-emerald-600">approved</Badge> : <Badge variant="secondary" className="ml-1 text-[10px]">pending</Badge>)}</div>
                            {loan.guarantor2_email && (
                              <div className="mt-0.5">{loan.guarantor2_name}{loan.guarantor2_declined ? <Badge variant="destructive" className="ml-1 text-[10px]">declined</Badge> : loan.guarantor2_approved ? <Badge className="ml-1 text-[10px] bg-emerald-600 hover:bg-emerald-600">approved</Badge> : <Badge variant="secondary" className="ml-1 text-[10px]">pending</Badge>}</div>
                            )}
                          </TableCell>
                          <TableCell>{getStatusBadge(loan.status)}</TableCell>
                          <TableCell>UGX {loan.remaining_balance?.toLocaleString()}</TableCell>
                          <TableCell>
                            <div className="flex gap-1 flex-wrap">
                              <Button size="sm" variant="outline" onClick={() => setTrackLoan(loan)}>
                                <Eye className="mr-1 h-3 w-3" /> Track approvals
                              </Button>

                              <Button size="sm" variant="ghost" onClick={() => printLoanStatement(loan)}>
                                <FileText className="mr-1 h-3 w-3" /> Statement
                              </Button>
                              {(loan.status === 'active' || loan.status === 'disbursed') && (loan.remaining_balance || 0) > 0 && (
                                <>
                                  <Button size="sm" variant="outline" onClick={() => {
                                    setSelectedLoanForPayment(loan);
                                    setShowEarlyPayDialog(true);
                                  }}>
                                    <CreditCard className="mr-1 h-3 w-3" /> Pay Early
                                  </Button>
                                  <Button size="sm" variant="default" onClick={() => {
                                    setMomoRepayLoan(loan);
                                    setMomoRepayPhone(employee?.phone || '');
                                    setMomoRepayAmount('');
                                    setMomoRepayStatus('idle');
                                    setShowMomoRepayDialog(true);
                                  }}>
                                    <Phone className="mr-1 h-3 w-3" /> Repay via MoMo
                                  </Button>
                                  <Button size="sm" variant="secondary" onClick={() => {
                                    setWalletRepayLoan(loan);
                                    setWalletRepayAmount('');
                                    setShowWalletRepayDialog(true);
                                  }}>
                                    <Wallet className="mr-1 h-3 w-3" /> Pay from Wallet
                                  </Button>
                                  <Button size="sm" variant="outline" className="border-primary text-primary" onClick={() => {
                                    setTopUpLoan(loan);
                                    setTopUpAmount('');
                                    setTopUpGuarantorId('');
                                    setTopUpDuration(String(loan.duration_months));
                                    setTopUpType((loan.loan_type || 'quick') as LoanType);
                                    setTopUpFrequency((loan.repayment_frequency || 'weekly') as RepaymentFrequency);
                                    setShowTopUpDialog(true);
                                  }}>
                                    <ArrowUpCircle className="mr-1 h-3 w-3" /> Top Up
                                  </Button>
                                </>
                              )}
                              {loan.status === 'guarantor_declined' && (
                                <>
                                  <Button size="sm" variant="outline" className="border-primary text-primary" onClick={() => {
                                    setChangeGuarantorLoan(loan);
                                    setNewGuarantorId('');
                                    setShowChangeGuarantorDialog(true);
                                  }}>
                                    <Users className="mr-1 h-3 w-3" /> Change Guarantor
                                  </Button>
                                  <Button size="sm" variant="secondary" onClick={() => {
                                    setModifyLoan(loan);
                                    setModifyAmount(String(loan.loan_amount || ''));
                                    setModifyDuration(String(loan.duration_months || ''));
                                    setModifyType((loan.loan_type || 'quick') as LoanType);
                                    setModifyFrequency((loan.repayment_frequency || 'weekly') as RepaymentFrequency);
                                    setModifyPurpose('');
                                    setModifyGuarantorId('');
                                    setShowModifyDialog(true);
                                  }}>
                                    <Edit className="mr-1 h-3 w-3" /> Modify Loan
                                  </Button>
                                </>
                              )}
                              {['pending_guarantor', 'pending_admin'].includes(loan.status) && (
                                <>
                                  <Button size="sm" variant="secondary" onClick={() => {
                                    setModifyLoan(loan);
                                    setModifyAmount(String(loan.loan_amount || ''));
                                    setModifyDuration(String(loan.duration_months || ''));
                                    setModifyType((loan.loan_type || 'quick') as LoanType);
                                    setModifyFrequency((loan.repayment_frequency || 'weekly') as RepaymentFrequency);
                                    setModifyPurpose('');
                                    setModifyGuarantorId('');
                                    setShowModifyDialog(true);
                                  }}>
                                    <Edit className="mr-1 h-3 w-3" /> Modify Loan
                                  </Button>
                                  <Button size="sm" variant="destructive" onClick={() => handleCancelLoan(loan)} disabled={submitting}>
                                    <XCircle className="mr-1 h-3 w-3" /> Cancel Loan
                                  </Button>
                                </>
                              )}
                              {loan.status === 'guarantor_declined' && (
                                <Button size="sm" variant="destructive" onClick={() => handleCancelLoan(loan)} disabled={submitting}>
                                  <XCircle className="mr-1 h-3 w-3" /> Cancel Loan
                                </Button>
                              )}
                              {loan.status === 'counter_offered' && (
                                <Button size="sm" variant="secondary" className="border-primary" onClick={() => {
                                  setCounterOfferLoan(loan);
                                  setShowCounterOfferDialog(true);
                                }}>
                                  <Eye className="mr-1 h-3 w-3" /> View Offer
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {myLoans.length === 0 && (
                        <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">No loans yet</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            {isAdmin() && (
              <TabsContent value="all-loans">
                <Card>
                  <CardHeader><CardTitle>All Loan Requests</CardTitle></CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Employee</TableHead>
                          <TableHead>Loan Type</TableHead>
                          <TableHead>Salary</TableHead>
                          <TableHead>Wallet</TableHead>
                          <TableHead>Amount</TableHead>
                          <TableHead>Duration</TableHead>
                          <TableHead>Total Repayable</TableHead>
                          <TableHead>Available Limit</TableHead>
                          <TableHead>Guarantor(s)</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Awaiting</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loans.map(loan => {
                          const emp = employees.find(e => e.email === loan.employee_email);
                          const limit = getLoanLimit(loan.employee_email, emp?.salary || 0, emp?.auth_user_id);
                          const cfg = LOAN_TYPE_CONFIG[(loan.loan_type || 'quick') as LoanType];
                          const needsG2 = !!loan.guarantor2_email;
                          const gBadge = (approved: boolean, declined: boolean) =>
                            approved ? <Badge variant="default" className="text-xs">Approved</Badge>
                              : declined ? <Badge variant="destructive" className="text-xs">Declined</Badge>
                              : <Badge variant="outline" className="text-xs">Pending</Badge>;
                          const pendingRevision = !!loan.revision_amount && !loan.revision_signed_at;
                          const awaiting = loan.status === 'pending_guarantor'
                            ? (!loan.guarantor_approved ? `${loan.guarantor_name || 'Guarantor 1'} (G1)` : needsG2 && !loan.guarantor2_approved ? `${loan.guarantor2_name || 'Guarantor 2'} (G2)` : 'Guarantor')
                            : loan.status === 'pending_admin' ? 'Administrator'
                            : loan.status === 'counter_offered' ? `${loan.employee_name} (borrower)`
                            : loan.status === 'revision_pending_signature' ? `${loan.employee_name} (signing revised terms)`
                            : '—';
                          return (
                          <TableRow key={loan.id}>
                            <TableCell>
                              <div>{loan.employee_name}</div>
                              <div className="text-xs text-muted-foreground">{loan.employee_email}</div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary" className="text-[10px]">{cfg?.label || loan.loan_type || 'Quick Loan'}</Badge>
                              <div className="text-[10px] text-muted-foreground mt-0.5">{loan.interest_rate}%/mo • {loan.repayment_frequency || 'monthly'}</div>
                            </TableCell>
                            <TableCell className="text-xs">UGX {(emp?.salary || 0).toLocaleString()}</TableCell>
                            <TableCell className="text-xs">UGX {Math.max(0, limit.walletBal).toLocaleString()}</TableCell>
                            <TableCell>
                              UGX {loan.loan_amount?.toLocaleString()}
                              {loan.is_topup && <Badge variant="outline" className="ml-1 text-[10px] border-primary text-primary">Top-Up</Badge>}
                              {pendingRevision && (
                                <div className="text-[10px] text-primary font-medium">Revised: UGX {Number(loan.revision_amount).toLocaleString()}</div>
                              )}
                            </TableCell>
                            <TableCell>
                              {loan.duration_months}mo {loan.repayment_frequency === 'weekly' ? `(${loan.total_weeks || '?'}wks, ${(loan.daily_interest_rate || 0).toFixed(2)}%/day)` : `(${loan.interest_rate}%)`}
                              {pendingRevision && (
                                <div className="text-[10px] text-primary font-medium">Revised: {loan.revision_duration_months}mo ({loan.revision_frequency})</div>
                              )}
                            </TableCell>
                            <TableCell>
                              UGX {loan.total_repayable?.toLocaleString()}
                              {pendingRevision && (
                                <div className="text-[10px] text-primary font-medium">Revised: UGX {Number(loan.revision_total_repayable || 0).toLocaleString()}</div>
                              )}
                            </TableCell>
                            <TableCell className="text-xs font-medium text-green-600">UGX {limit.availableLimit.toLocaleString()}</TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <div>
                                  <div className="text-xs">{loan.guarantor_name || '—'}</div>
                                  {gBadge(!!loan.guarantor_approved, !!loan.guarantor_declined)}
                                </div>
                                {needsG2 && (
                                  <div>
                                    <div className="text-xs">{loan.guarantor2_name}</div>
                                    {gBadge(!!loan.guarantor2_approved, !!loan.guarantor2_declined)}
                                  </div>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>{getStatusBadge(loan.status)}</TableCell>
                            <TableCell className="text-xs">{awaiting}</TableCell>
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setDetailsLoan(loan)}>
                                  <FileText className="mr-1 h-3 w-3" /> Details
                                </Button>
                                {(loan.status === 'pending_admin' || loan.status === 'revision_pending_signature') && (
                                  <Button size="sm" variant="outline" onClick={() => setReviewLoan(loan)} disabled={submitting}>
                                    <Shield className="mr-1 h-3 w-3" /> Review
                                  </Button>
                                )}
                                {loan.status === 'revision_pending_signature' && (
                                  <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => printLoanRevisionAgreement(loan)}>
                                    <Printer className="mr-1 h-3 w-3" /> Print revision
                                  </Button>
                                )}
                              </div>
                            </TableCell>

                          </TableRow>
                          );
                        })}
                        {loans.length === 0 && (
                          <TableRow><TableCell colSpan={12} className="text-center text-muted-foreground py-8">No loan requests</TableCell></TableRow>
                        )}

                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>
            )}

            {isAdmin() && (
              <TabsContent value="loan-tracker">
                <AdminLoanTracker />
              </TabsContent>
            )}

            {isAdmin() && (
              <TabsContent value="employee-limits">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      Credit Assessment — All Employees
                      {allAiLimitsLoading && <Badge variant="outline" className="text-xs">Analyzing...</Badge>}
                      {!allAiLimitsLoading && Object.keys(allAiLimits).length > 0 && (
                        <Badge variant="outline" className="text-xs">{Object.keys(allAiLimits).length} assessed</Badge>
                      )}
                      <Button variant="outline" size="sm" disabled={allAiLimitsLoading} onClick={fetchAllAiLimits}>
                        <Shield className="mr-2 h-4 w-4" /> Retry assessment
                      </Button>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {allAiLimitsLoading && Object.keys(allAiLimits).length === 0 ? (
                      <div className="text-center py-12 text-muted-foreground">
                        <Shield className="h-8 w-8 mx-auto mb-2 animate-pulse" />
                        <p>Analyzing employee credit profiles...</p>
                        <p className="text-xs mt-1">This may take a moment for all employees</p>
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Employee</TableHead>
                            <TableHead>Salary</TableHead>
                            <TableHead>Wallet</TableHead>
                            <TableHead>Risk Score</TableHead>
                            <TableHead>Loan Limit</TableHead>
                            <TableHead>Outstanding</TableHead>
                            <TableHead>Active Loans</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {employees.map((emp: any) => {
                            const aiData = allAiLimits[emp.id];
                            return (
                              <TableRow key={emp.id}>
                                <TableCell>
                                  <div className="font-medium">{emp.name}</div>
                                  <div className="text-xs text-muted-foreground">{emp.email}</div>
                                  {aiLimitErrors[emp.id] && <div className="text-xs text-destructive">{aiLimitErrors[emp.id]}</div>}
                                </TableCell>
                                <TableCell className="text-sm">UGX {(emp.salary || 0).toLocaleString()}</TableCell>
                                <TableCell className="text-sm">
                                  {aiData ? `UGX ${Math.max(0, aiData.wallet_balance || 0).toLocaleString()}` : '—'}
                                </TableCell>
                                <TableCell>
                                  {aiData ? (
                                    <Badge variant={aiData.risk_score >= 70 ? 'default' : aiData.risk_score >= 40 ? 'outline' : 'destructive'}>
                                      {aiData.risk_score}/100
                                    </Badge>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">—</span>
                                  )}
                                </TableCell>
                                <TableCell className="font-semibold text-green-600">
                                  {aiData ? `UGX ${(aiData.loan_limit || 0).toLocaleString()}` : '—'}
                                </TableCell>
                                <TableCell className="text-sm text-destructive">
                                  {aiData ? `UGX ${(aiData.outstanding || 0).toLocaleString()}` : '—'}
                                </TableCell>
                                <TableCell className="text-sm">
                                  {aiData ? aiData.active_loans : '—'}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            )}

            <TabsContent value="repayments">
              <RepaymentSchedule myLoans={myLoans} />
            </TabsContent>

            {isAdmin() && (
              <TabsContent value="appeals">
                <LoanAppealsPage />
              </TabsContent>
            )}

            <TabsContent value="guaranteed">
              <GuaranteedLoansTab
                guaranteedLoans={guaranteedLoans}
                onRevoke={handleRevokeGuarantee}
                submitting={submitting}
                getStatusBadge={getStatusBadge}
                printLoanStatement={printLoanStatement}
              />
            </TabsContent>
          </Tabs>}
      </div>

      <LoanDetailsDialog loan={detailsLoan} open={!!detailsLoan} onClose={() => setDetailsLoan(null)} />
      <LoanApprovalTracker loan={trackLoan} open={!!trackLoan} onOpenChange={(v) => { if (!v) setTrackLoan(null); }} />


      <LoanReviewModal
        loan={reviewLoan}
        open={!!reviewLoan}
        onClose={() => setReviewLoan(null)}
        onApprove={(loanId) => {
          handleAdminApproval(loanId, true);
          setReviewLoan(null);
        }}
        onReject={(loanId, reason) => {
          handleAdminApproval(loanId, false, reason);
          setReviewLoan(null);
        }}
        onCounterOffer={async (loanId, amount, comments) => {
          if (!employee) return;
          setSubmitting(true);
          try {
            const loan = loans.find(l => l.id === loanId);
            if (!loan) return;

            const { error } = await supabase.from('loans').update({
              status: 'counter_offered',
              counter_offer_amount: amount,
              counter_offer_by: employee.name,
              counter_offer_at: new Date().toISOString(),
              counter_offer_comments: comments,
              original_loan_amount: loan.original_loan_amount || loan.loan_amount,
            } as any).eq('id', loanId);
            if (error) throw error;

            // SMS to borrower
            await supabase.functions.invoke('send-sms', {
              body: {
                phone: loan.employee_phone,
                message: `Dear ${loan.employee_name}, management has reviewed your loan request of UGX ${loan.loan_amount.toLocaleString()} and can offer UGX ${amount.toLocaleString()}. ${comments ? 'Reason: ' + comments + '. ' : ''}Log in to accept or decline. - Great Agro Coffee`,
                userName: loan.employee_name,
                messageType: 'loan_counter_offer'
              }
            });

            toast({ title: "Counter Offer Sent", description: `${loan.employee_name} has been notified via SMS` });
            setReviewLoan(null);
            fetchLoans();
          } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
          } finally {
            setSubmitting(false);
          }
        }}
        onReviseTerms={async (loanId, revision) => {
          if (!employee) return;
          setSubmitting(true);
          try {
            const loan = loans.find(l => l.id === loanId);
            if (!loan) return;

            const { error } = await supabase.from('loans').update({
              status: 'revision_pending_signature',
              revision_amount: revision.amount,
              revision_duration_months: revision.months,
              revision_frequency: revision.frequency,
              revision_total_repayable: revision.totalRepayable,
              revision_installment: revision.installment,
              revision_note: revision.note,
              revision_by: employee.name,
              revision_at: new Date().toISOString(),
              revision_signed_at: null,
              revision_signature: null,
              revision_declined_reason: null,
            } as any).eq('id', loanId);
            if (error) throw error;

            await supabase.functions.invoke('send-sms', {
              body: {
                phone: loan.employee_phone,
                message: `Dear ${loan.employee_name}, management has revised your loan terms to UGX ${revision.amount.toLocaleString()} over ${revision.months} month(s), total repayable UGX ${revision.totalRepayable.toLocaleString()} (${revision.numInstallments} x UGX ${revision.installment.toLocaleString()}). Reason: ${revision.note}. Log in to review and sign the revised agreement. - Great Agro Coffee`,
                userName: loan.employee_name,
                messageType: 'loan_counter_offer'
              }
            });

            toast({ title: 'Revised terms sent', description: `${loan.employee_name} must sign the revised agreement before final approval` });
            setReviewLoan(null);
            setRevisionPrintLoan({
              ...loan,
              revision_amount: revision.amount,
              revision_duration_months: revision.months,
              revision_frequency: revision.frequency,
              revision_total_repayable: revision.totalRepayable,
              revision_installment: revision.installment,
              revision_note: revision.note,
              revision_by: employee.name,
              revision_at: new Date().toISOString(),
            });
            fetchLoans();
          } catch (err: any) {
            toast({ title: 'Error', description: err.message, variant: 'destructive' });
          } finally {
            setSubmitting(false);
          }
        }}
        onRecordPaperSignature={async (loanId) => {
          if (!employee) return;
          setSubmitting(true);
          try {
            const loan = loans.find(l => l.id === loanId);
            if (!loan) return;
            const now = new Date().toISOString();
            const freq = (loan.revision_frequency || loan.repayment_frequency || 'monthly') as RepaymentFrequency;
            const total = Number(loan.revision_total_repayable || 0);
            const installment = Number(loan.revision_installment || 0);
            const signature = `Signed on printed form (recorded by ${employee.name})`;

            const { error } = await supabase.from('loans').update({
              loan_amount: Number(loan.revision_amount || loan.loan_amount),
              original_loan_amount: loan.original_loan_amount || loan.loan_amount,
              duration_months: Number(loan.revision_duration_months || loan.duration_months),
              repayment_frequency: freq,
              total_weeks: freq === 'weekly' ? getLoanSchedule(Number(loan.revision_duration_months || loan.duration_months)).totalWeeks : loan.total_weeks,
              total_repayable: total,
              remaining_balance: total,
              monthly_installment: freq === 'weekly' ? null : installment,
              weekly_installment: freq === 'weekly' ? installment : null,
              status: 'pending_admin',
              revision_signed_at: now,
              revision_signature: signature,
              revision_terms_version: 'v2026.08-paper',
              terms_version: 'v2026.08-paper',
              terms_signature: signature,
              terms_accepted_at: now,
            } as any).eq('id', loanId);
            if (error) throw error;

            if (loan.employee_phone) {
              await supabase.functions.invoke('send-sms', {
                body: {
                  phone: loan.employee_phone,
                  message: `Dear ${loan.employee_name}, your signed acceptance of the revised loan terms (UGX ${Number(loan.revision_amount || 0).toLocaleString()} over ${loan.revision_duration_months} month(s)) has been recorded. The loan awaits final approval. - Great Agro Coffee`,
                  userName: loan.employee_name,
                  messageType: 'loan_counter_accepted'
                }
              });
            }

            toast({ title: 'Paper signature recorded', description: 'The loan is back in your queue — you can now approve & disburse' });
            setReviewLoan(null);
            fetchLoans();
          } catch (err: any) {
            toast({ title: 'Error', description: err.message, variant: 'destructive' });
          } finally {
            setSubmitting(false);
          }
        }}

        submitting={submitting}
      />
      <LoanTermsDialog
        open={!!revisionLoan}
        onOpenChange={(o) => { if (!o) setRevisionLoan(null); }}
        application={revisionApplication}
        submitting={submitting}
        title="Revised Loan Agreement — Signature Required"
        acceptLabel="Accept & Sign Revised Terms"
        notice={(revisionLoan ? `Management revised your loan terms${revisionLoan.revision_by ? ` (${revisionLoan.revision_by})` : ''}. Reason: ${revisionLoan.revision_note || '—'}. Signing below replaces the terms of your original application.` : undefined)!}
        onAccept={(meta) => handleSignRevision(meta)}
      />
      <Dialog open={!!revisionPrintLoan} onOpenChange={(o) => { if (!o) setRevisionPrintLoan(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Revised terms sent</DialogTitle>
          </DialogHeader>
          {revisionPrintLoan && (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                {revisionPrintLoan.employee_name} has been notified by SMS and must sign the revised agreement in the app before
                you can give final approval. Print the acceptance form for a signed paper copy.
              </p>
              <div className="rounded-lg border p-3 text-xs space-y-1">
                <div className="flex justify-between"><span className="text-muted-foreground">Revised amount</span><span className="font-semibold">UGX {Number(revisionPrintLoan.revision_amount || 0).toLocaleString()}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Duration</span><span className="font-semibold">{revisionPrintLoan.revision_duration_months} month(s) • {revisionPrintLoan.revision_frequency}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Installment</span><span className="font-semibold">UGX {Number(revisionPrintLoan.revision_installment || 0).toLocaleString()}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Total repayable</span><span className="font-semibold">UGX {Number(revisionPrintLoan.revision_total_repayable || 0).toLocaleString()}</span></div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setRevisionPrintLoan(null)}>Close</Button>
                <Button className="flex-1" onClick={() => printLoanRevisionAgreement(revisionPrintLoan)}>
                  <Printer className="mr-2 h-4 w-4" /> Print for signing
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <LoanRepaymentSlip

        open={showRepaymentSlip}
        onClose={() => setShowRepaymentSlip(false)}
        loanData={repaymentSlipData}
      />
    </LoanLayout>
  );
};

const RepaymentSchedule = ({ myLoans }: { myLoans: any[] }) => {
  const [repayments, setRepayments] = useState<any[]>([]);
  const activeLoans = myLoans.filter(l => l.status === 'active');

  useEffect(() => {
    if (activeLoans.length === 0) return;
    const fetchRepayments = async () => {
      const loanIds = activeLoans.map(l => l.id);
      const { data } = await supabase.from('loan_repayments').select('*').in('loan_id', loanIds).order('due_date', { ascending: true });
      setRepayments(data || []);
    };
    fetchRepayments();
  }, [myLoans]);

  const getRepaymentsByLoan = (loanId: string) => repayments.filter(r => r.loan_id === loanId);

  const printLoanSchedule = (loan: any) => {
    const loanRepayments = getRepaymentsByLoan(loan.id);
    const isWeekly = loan.repayment_frequency === 'weekly';
    const totalPaid = loanRepayments.reduce((s: number, r: any) => s + (r.amount_paid || 0), 0);

    const rows = loanRepayments.map((r: any) => `
      <tr>
        <td style="padding:6px 10px;border:1px solid #ddd;text-align:center">${r.installment_number}</td>
        <td style="padding:6px 10px;border:1px solid #ddd">${new Date(r.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
        <td style="padding:6px 10px;border:1px solid #ddd;text-align:right">UGX ${(r.amount_due || 0).toLocaleString()}</td>
        <td style="padding:6px 10px;border:1px solid #ddd;text-align:right">UGX ${(r.amount_paid || 0).toLocaleString()}</td>
        <td style="padding:6px 10px;border:1px solid #ddd;text-align:center;color:${r.status === 'paid' ? '#16a34a' : r.status === 'overdue' ? '#dc2626' : '#666'};font-weight:600">${r.status.toUpperCase()}</td>
      </tr>
    `).join('');

    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>Loan Repayment Program</title>
      <style>
        body{font:13px/1.6 system-ui;margin:0;padding:24px;color:#333}
        table{width:100%;border-collapse:collapse;margin:16px 0}
        th{padding:8px 10px;border:1px solid #333;background:#f1f3f4;font-size:12px;text-align:left}
        .header{text-align:center;border-bottom:2px solid #333;padding-bottom:12px;margin-bottom:20px}
        .summary{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:16px 0;font-size:13px}
        .summary div{padding:6px 0;border-bottom:1px solid #eee}
        .footer{text-align:center;font-size:10px;color:#888;margin-top:30px;border-top:1px solid #ddd;padding-top:10px}
        @media print{body{padding:15px}}
      </style>
    </head><body>
      <div class="header">
        <h2 style="margin:0 0 4px;color:#1a365d">GREAT AGRO COFFEE</h2>
        <p style="margin:0 0 2px;font-size:12px;font-weight:bold;color:#1a5632">A Member of YEDA Coffee Company Limited</p>
        <p style="margin:0 0 6px;font-size:11px;color:#666">P.O Box 431420, Kasese, Uganda</p>
        <h3 style="margin:0;font-weight:normal;color:#555">Loan Repayment Program</h3>
      </div>

      <div class="summary">
        <div><strong>Borrower:</strong> ${loan.employee_name}</div>
        <div><strong>Loan Date:</strong> ${new Date(loan.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
        <div><strong>Principal Amount:</strong> UGX ${(loan.loan_amount || 0).toLocaleString()}</div>
        <div><strong>Interest:</strong> ${isWeekly ? `${(loan.daily_interest_rate || 0).toFixed(2)}% daily` : `${loan.interest_rate}% monthly`}</div>
        <div><strong>Total Repayable:</strong> UGX ${(loan.total_repayable || 0).toLocaleString()}</div>
        <div><strong>Frequency:</strong> ${isWeekly ? `Weekly (${loan.total_weeks} weeks)` : `Monthly (${loan.duration_months} months)`}</div>
        <div><strong>Installment:</strong> UGX ${(loan.monthly_installment || 0).toLocaleString()} / ${isWeekly ? 'week' : 'month'}</div>
        <div><strong>Remaining Balance:</strong> UGX ${(loan.remaining_balance || 0).toLocaleString()}</div>
        <div><strong>Guarantor:</strong> ${loan.guarantor_name || 'N/A'}</div>
        <div><strong>Total Paid:</strong> UGX ${totalPaid.toLocaleString()}</div>
      </div>

      <table>
        <thead><tr><th style="text-align:center">#</th><th>Due Date</th><th style="text-align:right">Amount Due (UGX)</th><th style="text-align:right">Amount Paid (UGX)</th><th style="text-align:center">Status</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>

      <div class="footer">
        <p>Generated on ${new Date().toLocaleString()}</p>
        <p>This is a computer-generated document. For queries, contact the Finance Department.</p>
      </div>
    </body></html>`;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
    }
  };

  const downloadLoanSchedule = (loan: any) => {
    const loanRepayments = getRepaymentsByLoan(loan.id);
    const isWeekly = loan.repayment_frequency === 'weekly';
    let csv = 'Installment,Due Date,Amount Due (UGX),Amount Paid (UGX),Status\n';
    loanRepayments.forEach((r: any) => {
      csv += `${r.installment_number},${new Date(r.due_date).toLocaleDateString()},${r.amount_due || 0},${r.amount_paid || 0},${r.status}\n`;
    });
    csv += `\nLoan Summary\n`;
    csv += `Principal,UGX ${loan.loan_amount}\n`;
    csv += `Total Repayable,UGX ${loan.total_repayable}\n`;
    csv += `Frequency,${isWeekly ? 'Weekly' : 'Monthly'}\n`;
    csv += `Remaining Balance,UGX ${loan.remaining_balance}\n`;

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `repayment-program-${loan.id.slice(0, 8)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (activeLoans.length === 0) {
    return (
      <Card>
        <CardHeader><CardTitle>Repayment Schedule</CardTitle></CardHeader>
        <CardContent>
          <p className="text-center text-muted-foreground py-8">No active loans with repayment schedules</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {activeLoans.map(loan => {
        const loanRepayments = getRepaymentsByLoan(loan.id);
        const isWeekly = loan.repayment_frequency === 'weekly';
        const totalPaid = loanRepayments.reduce((s: number, r: any) => s + (r.amount_paid || 0), 0);
        const progress = loan.total_repayable ? Math.round((totalPaid / loan.total_repayable) * 100) : 0;

        return (
          <Card key={loan.id}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <CardTitle className="text-base">
                  Loan — UGX {(loan.loan_amount || 0).toLocaleString()}
                  <Badge variant="outline" className="ml-2 text-xs">
                    {isWeekly ? `${loan.total_weeks} weeks` : `${loan.duration_months} months`}
                  </Badge>
                </CardTitle>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => downloadLoanSchedule(loan)}>
                    <Download className="h-3.5 w-3.5 mr-1" /> Download
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => printLoanSchedule(loan)}>
                    <Printer className="h-3.5 w-3.5 mr-1" /> Print
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 text-sm">
                <div>
                  <span className="text-muted-foreground">Principal:</span>
                  <span className="ml-1 font-medium">UGX {(loan.loan_amount || 0).toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Interest:</span>
                  <span className="ml-1 font-medium">{isWeekly ? `${(loan.daily_interest_rate || 0).toFixed(2)}%/day` : `${loan.interest_rate}%/mo`}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Installment:</span>
                  <span className="ml-1 font-medium">UGX {(loan.monthly_installment || 0).toLocaleString()}/{isWeekly ? 'wk' : 'mo'}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Remaining:</span>
                  <span className="ml-1 font-medium text-destructive">UGX {(loan.remaining_balance || 0).toLocaleString()}</span>
                </div>
              </div>
              <div className="mt-2">
                <div className="flex justify-between text-xs text-muted-foreground mb-1">
                  <span>Repayment progress</span>
                  <span>{progress}%</span>
                </div>
                <div className="h-2 bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Amount Due</TableHead>
                    <TableHead>Amount Paid</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loanRepayments.map(r => (
                    <TableRow key={r.id}>
                      <TableCell>{r.installment_number}</TableCell>
                      <TableCell>{new Date(r.due_date).toLocaleDateString()}</TableCell>
                      <TableCell>UGX {(r.amount_due || 0).toLocaleString()}</TableCell>
                      <TableCell>UGX {(r.amount_paid || 0).toLocaleString()}</TableCell>
                      <TableCell>
                        <Badge variant={r.status === 'paid' ? 'default' : r.status === 'overdue' ? 'destructive' : 'outline'}>
                          {r.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {loanRepayments.length === 0 && (
                    <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-4">No installments found</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};

const GuaranteedLoansTab = ({ guaranteedLoans, onRevoke, submitting, getStatusBadge, printLoanStatement }: {
  guaranteedLoans: any[];
  onRevoke: (loanId: string) => void;
  submitting: boolean;
  getStatusBadge: (status: string) => React.ReactNode;
  printLoanStatement: (loan: any) => void;
}) => {
  const [repayments, setRepayments] = useState<Record<string, any[]>>({});
  const [expandedLoan, setExpandedLoan] = useState<string | null>(null);

  const fetchRepaymentsForLoan = async (loanId: string) => {
    if (repayments[loanId]) {
      setExpandedLoan(expandedLoan === loanId ? null : loanId);
      return;
    }
    const { data } = await supabase.from('loan_repayments').select('*').eq('loan_id', loanId).order('due_date', { ascending: true });
    setRepayments(prev => ({ ...prev, [loanId]: data || [] }));
    setExpandedLoan(loanId);
  };

  if (guaranteedLoans.length === 0) {
    return (
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5" /> Loans I've Guaranteed</CardTitle></CardHeader>
        <CardContent>
          <p className="text-center text-muted-foreground py-8">You haven't guaranteed any loans yet.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5" /> Loans I've Guaranteed</CardTitle>
          <p className="text-sm text-muted-foreground">Track loans you've guaranteed and their repayment progress. You can revoke your guarantee if admin hasn't approved yet.</p>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Borrower</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Total Repayable</TableHead>
                <TableHead>Remaining</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {guaranteedLoans.map(loan => {
                const progress = loan.total_repayable ? Math.round(((loan.total_repayable - (loan.remaining_balance || 0)) / loan.total_repayable) * 100) : 0;
                const canRevoke = loan.status === 'pending_admin' && !loan.admin_approved;
                return (
                  <React.Fragment key={loan.id}>
                    <TableRow>
                      <TableCell>
                        <div className="font-medium">{loan.employee_name}</div>
                        <div className="text-xs text-muted-foreground">{loan.employee_email}</div>
                      </TableCell>
                      <TableCell>UGX {(loan.loan_amount || 0).toLocaleString()}</TableCell>
                      <TableCell>{loan.duration_months}mo</TableCell>
                      <TableCell>UGX {(loan.total_repayable || 0).toLocaleString()}</TableCell>
                      <TableCell>
                        <div>UGX {(loan.remaining_balance || 0).toLocaleString()}</div>
                        {loan.status === 'active' && (
                          <div className="mt-1">
                            <div className="h-1.5 w-20 bg-muted rounded-full overflow-hidden">
                              <div className="h-full bg-primary rounded-full" style={{ width: `${progress}%` }} />
                            </div>
                            <span className="text-[10px] text-muted-foreground">{progress}% paid</span>
                          </div>
                        )}
                      </TableCell>
                      <TableCell>{getStatusBadge(loan.status)}</TableCell>
                      <TableCell className="text-sm">{new Date(loan.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {['active', 'completed', 'defaulted'].includes(loan.status) && (
                            <>
                              <Button size="sm" variant="ghost" onClick={() => fetchRepaymentsForLoan(loan.id)}>
                                <Eye className="mr-1 h-3 w-3" /> {expandedLoan === loan.id ? 'Hide' : 'View'} Schedule
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => printLoanStatement(loan)}>
                                <FileText className="mr-1 h-3 w-3" /> Statement
                              </Button>
                            </>
                          )}
                          {canRevoke && (
                            <Button size="sm" variant="destructive" onClick={() => onRevoke(loan.id)} disabled={submitting}>
                              <ShieldOff className="mr-1 h-3 w-3" /> Revoke Guarantee
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                    {expandedLoan === loan.id && repayments[loan.id] && (
                      <TableRow>
                        <TableCell colSpan={8} className="bg-muted/30 p-4">
                          <div className="text-sm font-semibold mb-2">Repayment Schedule for {loan.employee_name}</div>
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Due Date</TableHead>
                                <TableHead>Amount Due</TableHead>
                                <TableHead>Amount Paid</TableHead>
                                <TableHead>Status</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {repayments[loan.id]!.map((r: any) => (
                                <TableRow key={r.id}>
                                  <TableCell>{r.installment_number}</TableCell>
                                  <TableCell>{new Date(r.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</TableCell>
                                  <TableCell>UGX {(r.amount_due || 0).toLocaleString()}</TableCell>
                                  <TableCell>UGX {(r.amount_paid || 0).toLocaleString()}</TableCell>
                                  <TableCell>
                                    <Badge variant={r.status === 'paid' ? 'default' : r.status === 'overdue' ? 'destructive' : 'outline'}>
                                      {r.status}
                                    </Badge>
                                  </TableCell>
                                </TableRow>
                              ))}
                              {repayments[loan.id]!.length === 0 && (
                                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-4">No installments yet</TableCell></TableRow>
                              )}
                            </TableBody>
                          </Table>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export default QuickLoans;
