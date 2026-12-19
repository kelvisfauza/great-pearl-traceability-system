import React, { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useUserAccount } from '@/hooks/useUserAccount';
import { useAuth } from '@/contexts/AuthContext';
import { Smartphone, AlertTriangle, Printer, ShieldCheck, Loader2, Clock, Zap, CheckCircle2, Landmark } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useWithdrawalControl } from '@/hooks/useWithdrawalControl';
import { useSundayWithdrawals } from '@/hooks/useSundayWithdrawals';
import { useWithdrawalLimits } from '@/hooks/useWithdrawalLimits';
import { withdrawalHighValueFlag } from '@/lib/withdrawalApprovalRules';
import { withdrawalServiceCharge } from '@/lib/withdrawalServiceCharge';
import { assertWalletWithdrawalAllowed } from '@/lib/walletWithdrawalGuard';
import { useWalletWithdrawalGuard } from '@/hooks/useWalletWithdrawalGuard';
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from '@/components/ui/input-otp';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface InstantEligibility {
  eligible: boolean;
  self_deposit_balance: number;
  max_instant_amount: number;
  today_withdrawn: number;
  daily_limit: number;
  deposit_phone: string | null;
  reason: string;
  next_eligible_at?: string;
}

interface WithdrawalModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availableAmount: number;
  walletBalance?: number;
  overdraftHeadroom?: number;
}

type Step = 'amount' | 'verify' | 'done';

const UG_BANKS = [
  'Stanbic Bank Uganda',
  'Centenary Bank',
  'DFCU Bank',
  'Absa Bank Uganda',
  'Equity Bank Uganda',
  'Bank of Africa',
  'Housing Finance Bank',
  'Post Bank Uganda',
  'Standard Chartered Bank',
  'KCB Bank Uganda',
  'NCBA Bank Uganda',
  'Diamond Trust Bank',
  'Cairo Bank Uganda',
  'Ecobank Uganda',
  'Finance Trust Bank',
  'Opportunity Bank',
  'Pride Bank',
  'Exim Bank Uganda',
  'Bank of Baroda',
  'Citibank Uganda',
  'UBA Uganda',
  'Guaranty Trust Bank',
  'I&M Bank Uganda',
];

export const WithdrawalModal: React.FC<WithdrawalModalProps> = ({
  open,
  onOpenChange,
  availableAmount: availableBeforeLock,
  walletBalance,
  overdraftHeadroom = 0,
}) => {
  const [amount, setAmount] = useState('');
  const [channel, setChannel] = useState<'CASH' | 'MOBILE_MONEY' | 'BANK'>('CASH');
  const [mobileNumber, setMobileNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<Step>('amount');
  const [verificationCode, setVerificationCode] = useState('');
  const [codeDelivery, setCodeDelivery] = useState<'sms' | 'email' | null>(null);
  // The code service's own words when the code went somewhere other than a plain text or email (WhatsApp, or both).
  const [codeSentNote, setCodeSentNote] = useState<string | null>(null);
  const [sendingCode, setSendingCode] = useState(false);
  const [completedRef, setCompletedRef] = useState('');
  const [completedAmount, setCompletedAmount] = useState(0);
  const [autoReview, setAutoReview] = useState<null | 'checking' | 'approved' | 'rejected' | 'manual'>(null);
  const { createWithdrawalRequest, refreshAccount } = useUserAccount();
  const { user, employee } = useAuth();
  const { toast } = useToast();
  const { isWithdrawalDisabled } = useWithdrawalControl();
  const { enabled: sundayWithdrawalsEnabled, blockedToday: sundayBlocked } = useSundayWithdrawals();
  const baseWithdrawalStatus = isWithdrawalDisabled();
  const withdrawalStatus = sundayBlocked
    ? {
        disabled: true,
        reason: 'Withdrawals are closed on Sundays. Please try again on Monday.',
        until: null as string | null,
      }
    : baseWithdrawalStatus;
  const { validateAmount: validateLimits } = useWithdrawalLimits();
  const walletGuard = useWalletWithdrawalGuard(open);
  const isWalletFrozen = walletGuard.blocked;
  const walletLockedAmount = Math.max(0, Number((employee as any)?.wallet_locked_amount || 0));
  const walletLockedReason = (employee as any)?.wallet_locked_reason || '';
  // Locked wallet money cannot be paid out, but a locked person may use approved overdraft
  // (owner decision, 15 Dec 2026). What they already took from the locked balance uses up the
  // same overdraft room; the payment step applies the same sum, so the amount is capped here.
  const [usedAgainstLock, setUsedAgainstLock] = useState<number | null>(null);
  useEffect(() => {
    if (!open || walletLockedAmount <= 0 || overdraftHeadroom <= 0) return;
    let cancelled = false;
    (supabase as any).rpc('my_overdraft_used_against_lock').then(({ data, error }: any) => {
      // Unknown usage offers no overdraft rather than an amount the payment step would refuse.
      if (!cancelled) setUsedAgainstLock(error ? null : Math.max(0, Number(data || 0)));
    });
    return () => { cancelled = true; };
  }, [open, walletLockedAmount, overdraftHeadroom]);
  const usableOverdraft = walletLockedAmount > 0
    ? (usedAgainstLock === null ? 0 : Math.max(0, overdraftHeadroom - usedAgainstLock))
    : overdraftHeadroom;
  const ownFundsBeforeLock = typeof walletBalance === 'number'
    ? Math.max(0, walletBalance)
    : Math.max(0, availableBeforeLock - overdraftHeadroom);
  const lockApplies = walletLockedAmount > 0 && ownFundsBeforeLock > 0;
  const unlockedOwnFunds = Math.max(0, ownFundsBeforeLock - walletLockedAmount);
  const availableAmount = lockApplies
    ? unlockedOwnFunds + usableOverdraft
    : Math.max(0, availableBeforeLock - (overdraftHeadroom - usableOverdraft));
  
  // Instant withdrawal state
  const [instantEligibility, setInstantEligibility] = useState<InstantEligibility | null>(null);
  const [instantLoading, setInstantLoading] = useState(false);
  const [showInstantConfirm, setShowInstantConfirm] = useState(false);
  const [eligibilityLoading, setEligibilityLoading] = useState(false);
  const [eligibilityResolved, setEligibilityResolved] = useState(false);
  const [useInstant, setUseInstant] = useState(false);
  const [overdraftAccepted, setOverdraftAccepted] = useState(false);

  // Bank deposit payout mode
  const [payoutMode, setPayoutMode] = useState<'MOBILE' | 'BANK'>('MOBILE');
  const [bankBranch, setBankBranch] = useState('');
  const [bankSubmitting, setBankSubmitting] = useState(false);
  const [bankSubmitted, setBankSubmitted] = useState(false);

  // Hard re-entry lock — a ref so simultaneous clicks can't slip past the
  // async `instantLoading` state update and fire duplicate withdrawals.
  const submittingRef = useRef(false);

  // All mobile withdrawals are approval requests (Admin -> Finance).
  useEffect(() => {
    if (payoutMode === 'MOBILE') setChannel('MOBILE_MONEY');
  }, [payoutMode, open]);
  useEffect(() => {
    if (open && !mobileNumber && employee?.phone) setMobileNumber(employee.phone);
  }, [open, employee?.phone]);

  // Wallet-only spendable (fallback when not provided)
  const walletOnly = lockApplies
    ? unlockedOwnFunds
    : typeof walletBalance === 'number'
      ? Math.max(0, walletBalance)
      : Math.max(0, availableAmount - usableOverdraft);

  // Check if instant withdrawals are within operating hours (Mon-Sat, before 7:15 PM EAT)
  const getOperatingHoursStatus = () => {
    const nowEAT = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Nairobi" }));
    const day = nowEAT.getDay(); // 0=Sun, 6=Sat
    const minutesOfDay = nowEAT.getHours() * 60 + nowEAT.getMinutes();
    const CUTOFF = 19 * 60 + 15; // 7:15 PM EAT
    if (day === 0 && !sundayWithdrawalsEnabled) return { closed: true, reason: "Instant withdrawals are not available on Sundays. Available Mon–Sat before 7:15 PM." };
    if (minutesOfDay >= CUTOFF) return { closed: true, reason: "Instant withdrawals close at 7:15 PM daily. Please try again tomorrow morning." };
    return { closed: false, reason: "" };
  };

  // Fetch instant withdrawal eligibility when modal opens
  useEffect(() => {
    if (open && (employee?.email || user?.email)) {
      const fetchEligibility = async () => {
        setEligibilityLoading(true);
        setEligibilityResolved(false);

        // Check operating hours first
        const opStatus = getOperatingHoursStatus();
        if (opStatus.closed) {
          setInstantEligibility({
            eligible: false,
            self_deposit_balance: 0,
            max_instant_amount: 0,
            today_withdrawn: 0,
            daily_limit: 100000,
            deposit_phone: null,
            reason: opStatus.reason,
          });
          setEligibilityLoading(false);
          setEligibilityResolved(true);
          return;
        }
        try {
          const { data, error } = await supabase.rpc('get_instant_withdrawal_eligibility', {
            p_user_email: employee?.email || user?.email || '',
          });

          if (error) {
            throw error;
          }

          if (data && typeof data === 'object' && !Array.isArray(data)) {
            const eligibilityData = data as Record<string, unknown>;
            setInstantEligibility(({
              eligible: Boolean(eligibilityData["eligible"]),
              self_deposit_balance: Number(eligibilityData["self_deposit_balance"] ?? 0),
              max_instant_amount: Number(eligibilityData["max_instant_amount"] ?? 0),
              today_withdrawn: Number(eligibilityData["today_withdrawn"] ?? 0),
              daily_limit: Number(eligibilityData["daily_limit"] ?? 100000),
              deposit_phone: typeof eligibilityData["deposit_phone"] === 'string' ? eligibilityData["deposit_phone"] : null,
              reason: typeof eligibilityData["reason"] === 'string'
                ? eligibilityData["reason"]
                : 'Instant withdrawal is unavailable right now.',
              next_eligible_at: typeof eligibilityData["next_eligible_at"] === 'string'
                ? eligibilityData["next_eligible_at"]
                : undefined,
            } as any));
          } else {
            setInstantEligibility({
              eligible: false,
              self_deposit_balance: 0,
              max_instant_amount: 0,
              today_withdrawn: 0,
              daily_limit: 100000,
              deposit_phone: null,
              reason: 'Instant withdrawal is unavailable right now.',
            });
          }
        } catch (err) {
          console.error('Error fetching instant eligibility:', err);
          setInstantEligibility({
            eligible: false,
            self_deposit_balance: 0,
            max_instant_amount: 0,
            today_withdrawn: 0,
            daily_limit: 100000,
            deposit_phone: null,
            reason: 'Could not check your instant withdrawal limit right now. Please try again.',
          });
        } finally {
          setEligibilityLoading(false);
          setEligibilityResolved(true);
        }
      };
      fetchEligibility();
    }
  }, [open, employee?.email, user?.email]);

  const isUgandanMobileNumber = (value: string) => {
    const normalizedValue = value.replace(/\s/g, '').replace(/^\+/, '');
    return /^(070|074|075|076|077|078|079)\d{7}$/.test(normalizedValue) || /^(256(?:70|74|75|76|77|78|79))\d{7}$/.test(normalizedValue);
  };

  const handleInstantWithdraw = async () => {
    if (!instantEligibility?.eligible || !amount) return;
    const withdrawalAmount = parseFloat(amount);
    if (withdrawalAmount < 2000 || withdrawalAmount > (instantEligibility.max_instant_amount || 0)) return;

    // Hard guard against double-click / re-entry storms.
    if (submittingRef.current || instantLoading) {
      return;
    }

    if (withdrawalStatus.disabled) {
      toast({
        title: '🚫 Withdrawals Disabled',
        description: withdrawalStatus.reason || 'Withdrawals are temporarily paused. Please try again later.',
        variant: 'destructive',
      });
      return;
    }

    if (isWalletFrozen) {
      toast({
        title: '🧊 Wallet Frozen',
        description: walletGuard.message || 'Checking your wallet status. Please try again shortly.',
        variant: 'destructive',
      });
      return;
    }

    const instantLimitCheck = await validateLimits(user?.id, withdrawalAmount);
    if (!instantLimitCheck.ok) {
      toast({
        title: 'Withdrawal limit reached',
        description: instantLimitCheck.reason || 'This amount exceeds the configured withdrawal limit.',
        variant: 'destructive',
      });
      return;
    }

    setInstantLoading(true);
    submittingRef.current = true;
    try {
      await assertWalletWithdrawalAllowed(supabase, employee?.email || user?.email || '');
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Not authenticated');

      const phoneToUse = (instantEligibility.deposit_phone || employee?.phone || mobileNumber || '').trim();
      if (!phoneToUse) throw new Error('No phone number available for instant withdrawal. Please enter your mobile money number.');
      if (!isUgandanMobileNumber(phoneToUse)) throw new Error('Enter a valid MTN or Airtel mobile money number to continue.');

      const { data, error } = await supabase.functions.invoke('instant-withdrawal', {
        body: { amount: withdrawalAmount, depositPhone: phoneToUse, acceptOverdraft: overdraftAccepted },
      });

      if (error) throw new Error(error.message || 'Instant withdrawal failed');
      if (!data?.ok || data?.error) throw new Error(data?.error || 'Instant withdrawal failed');

      setCompletedRef(data.ref || 'INSTANT');
      setCompletedAmount(withdrawalAmount);
      setStep('done');
      setUseInstant(true);

      const isPendingApproval = data.status === 'pending_approval';
      toast({
        title: isPendingApproval ? "⏳ Withdrawal Request Created!" : "💸 Instant Withdrawal Sent!",
        description: isPendingApproval
          ? `UGX ${withdrawalAmount.toLocaleString()} withdrawal request created. Awaiting admin approval — you'll be notified once processed.`
          : `UGX ${withdrawalAmount.toLocaleString()} sent to ${data.phone || instantEligibility.deposit_phone}. No approval needed!`,
        duration: 8000,
      });
    } catch (error: any) {
      console.error('Instant withdrawal error:', error);
      toast({
        title: "Instant Withdrawal Failed",
        description: error.message || "Could not process instant withdrawal. Try regular withdrawal.",
        variant: "destructive",
      });
    } finally {
      setInstantLoading(false);
      submittingRef.current = false;
    }
  };

  const numberToWords = (num: number): string => {
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
      'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    if (num === 0) return 'Zero';
    if (num < 20) return ones[num]!;
    if (num < 100) return tens[Math.floor(num / 10)] + (num % 10 ? ' ' + ones[num % 10] : '');
    if (num < 1000) return ones[Math.floor(num / 100)] + ' Hundred' + (num % 100 ? ' and ' + numberToWords(num % 100) : '');
    if (num < 1000000) return numberToWords(Math.floor(num / 1000)) + ' Thousand' + (num % 1000 ? ' ' + numberToWords(num % 1000) : '');
    return numberToWords(Math.floor(num / 1000000)) + ' Million' + (num % 1000000 ? ' ' + numberToWords(num % 1000000) : '');
  };

  const printVoucher = (ref: string, amt: number) => {
    const w = window.open('', '_blank');
    if (!w) return;
    const empName = employee?.name || user?.email || 'Employee';
    const amtWords = numberToWords(Math.round(amt)) + ' Shillings Only';
    const now = new Date();
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>Withdrawal Voucher - ${ref}</title>
<style>
  body{font:13px/1.5 'Segoe UI',system-ui,sans-serif;margin:0;padding:20px;color:#000}
  .voucher{max-width:700px;margin:0 auto;border:2px solid #000;padding:0}
  .header{text-align:center;padding:16px;border-bottom:2px solid #000;background:#f8f8f8}
  .header h1{margin:0;font-size:16px;text-transform:uppercase;letter-spacing:1px}
  .header h2{margin:4px 0 0;font-size:13px;font-weight:normal}
  .header .sub{font-size:11px;color:#555;margin-top:2px}
  .title{text-align:center;padding:10px;background:#000;color:#fff;font-weight:bold;font-size:14px;letter-spacing:2px}
  .body{padding:20px}
  .row{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dotted #ccc}
  .row:last-child{border:none}
  .label{color:#555;font-size:12px}
  .value{font-weight:600}
  .amount-box{border:2px solid #000;padding:12px;margin:16px 0;text-align:center;background:#fafafa}
  .amount-box .big{font-size:22px;font-weight:bold}
  .amount-box .words{font-size:11px;font-style:italic;margin-top:4px;color:#333}
  .signatures{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:30px;padding-top:10px}
  .sig-block{text-align:center}
  .sig-line{border-top:1px solid #000;margin-top:40px;padding-top:4px;font-size:11px}
  .footer{text-align:center;padding:10px;border-top:2px solid #000;font-size:10px;color:#666}
  .stamp{border:2px dashed #999;padding:8px;text-align:center;font-size:10px;color:#999;margin-top:16px}
  .verified-badge{text-align:center;margin:10px 0;padding:6px;background:#e8f5e9;border:1px solid #4caf50;border-radius:4px;font-size:11px;color:#2e7d32}
  @media print{body{padding:0}.voucher{border:2px solid #000}}
</style></head><body onload="window.print();">
<div class="voucher">
  <div class="header">
    <h1>Great Agro Coffee.</h1>
    <p style="font-size:12px;font-weight:bold;color:#1a5632;margin:2px 0;">A Member of YEDA Coffee Company Limited</p>
    <p style="font-size:11px;color:#666;margin:2px 0;">P.O Box 431420, Kasese, Uganda | +256 393 001 626 / +256 393 101 103</p>
    <h2>Employee Withdrawal Payment Voucher</h2>
  </div>
  <div class="title">PAYMENT VOUCHER</div>
  <div class="body">
    <div class="verified-badge">✅ Email Verified — This withdrawal was authenticated via email verification code</div>
    <div class="row"><span class="label">Voucher Reference:</span><span class="value">${ref}</span></div>
    <div class="row"><span class="label">Date:</span><span class="value">${now.toLocaleDateString('en-UG', {day:'2-digit',month:'long',year:'numeric'})}</span></div>
    <div class="row"><span class="label">Time:</span><span class="value">${now.toLocaleTimeString('en-UG', {hour:'2-digit',minute:'2-digit'})}</span></div>
    <div class="row"><span class="label">Employee Name:</span><span class="value">${empName}</span></div>
    <div class="row"><span class="label">Employee Email:</span><span class="value">${user?.email || ''}</span></div>
    <div class="row"><span class="label">Payment Channel:</span><span class="value">Cash Payment</span></div>
    <div class="row"><span class="label">Source:</span><span class="value">Loyalty Rewards Balance</span></div>
    <div class="amount-box">
      <div class="big">UGX ${amt.toLocaleString()}</div>
      <div class="words">${amtWords}</div>
    </div>
    <div class="signatures">
      <div class="sig-block">
        <div class="sig-line">Employee Signature</div>
      </div>
      <div class="sig-block">
        <div class="sig-line">Authorized By (Admin/Finance)</div>
      </div>
    </div>
    <div class="stamp">OFFICE STAMP / SEAL</div>
  </div>
  <div class="footer">This voucher must be presented to the Finance Department for payment processing. Valid for 7 days from date of issue.<br/>Generated: ${now.toISOString()}</div>
</div>
</body></html>`);
    w.document.close();
  };

  const formatCurrency = (amount: number) => {
    return `UGX ${amount.toLocaleString()}`;
  };

  const generateAndSendCode = async (again = false) => {
    setSendingCode(true);
    try {
      await assertWalletWithdrawalAllowed(supabase, employee?.email || user?.email || '');
      const { data, error } = await supabase.functions.invoke('withdrawal-request-verification', {
        body: {
          action: 'send_code',
          amount: amount ? Number(amount) : undefined,
          method: channel || undefined,
          // A resend means the first code did not arrive: send the new one by text and email.
          ...(again ? { channel: 'text_email' } : {}),
        },
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Could not send the withdrawal code.');
      setCodeDelivery(data.delivery === 'email' ? 'email' : 'sms');
      setCodeSentNote(data.delivery === 'sms' || data.delivery === 'email' ? null : data.message || null);

      toast({
        title: 'Verification Code Sent',
        description: data.delivery === 'sms'
          ? `A 5-digit code has been sent to your phone${employee?.phone ? ` (****${employee.phone.slice(-4)})` : ''}.`
          : data.delivery === 'email'
            ? `SMS was unavailable, so the code was sent to your email (${employee?.email || user?.email}).`
            : data.message || 'A 5-digit code has been sent to you.',
      });

      setStep('verify');
    } catch (error) {
      console.error('Error sending verification code:', error);
      toast({
        title: 'Failed to Send Code',
        description: error instanceof Error ? error.message : 'Could not send the withdrawal code. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSendingCode(false);
    }
  };

  const handleAmountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount) return;

    if (withdrawalStatus.disabled) {
      toast({
        title: 'Withdrawals Disabled',
        description: withdrawalStatus.reason || 'Withdrawals are temporarily paused. Please try again later.',
        variant: 'destructive',
      });
      return;
    }

    if (isWalletFrozen) {
      toast({
        title: 'Wallet Frozen',
        description: walletGuard.message || 'Checking your wallet status. Please try again shortly.',
        variant: 'destructive',
      });
      return;
    }

    const withdrawalAmount = parseFloat(amount);
    if (withdrawalAmount + withdrawalServiceCharge(withdrawalAmount) > availableAmount || withdrawalAmount < 2000) return;

    // For cash, enforce round amounts (multiples of 500)
    if (channel === 'CASH' && withdrawalAmount % 500 !== 0) {
      toast({
        title: "Invalid Cash Amount",
        description: "Cash withdrawals must be in round figures (multiples of 500). E.g. 2000, 2500, 5000.",
        variant: "destructive",
      });
      return;
    }

    // Enforce HR-configured global withdrawal limits (per-transaction + daily)
    const limitCheck = await validateLimits(user?.id, withdrawalAmount);
    if (!limitCheck.ok) {
      toast({
        title: "Withdrawal limit reached",
        description: limitCheck.reason || "This amount exceeds the configured withdrawal limit.",
        variant: "destructive",
      });
      return;
    }

    await generateAndSendCode();
  };

  const handleVerifyAndWithdraw = async () => {
    if (withdrawalStatus.disabled) {
      toast({
        title: 'Withdrawals Disabled',
        description: withdrawalStatus.reason || 'Withdrawals are temporarily paused. Please try again later.',
        variant: 'destructive',
      });
      return;
    }

    if (isWalletFrozen) {
      toast({
        title: 'Wallet Frozen',
        description: walletGuard.message || 'Checking your wallet status. Please try again shortly.',
        variant: 'destructive',
      });
      return;
    }

    setLoading(true);
    try {
      await assertWalletWithdrawalAllowed(supabase, employee?.email || user?.email || '');
      const { data: verification, error: verificationError } = await supabase.functions.invoke('withdrawal-request-verification', {
        body: { action: 'verify_code', code: verificationCode },
      });
      if (verificationError) throw verificationError;
      if (!verification?.success) throw new Error(verification?.error || 'The withdrawal code could not be verified.');

      const withdrawalAmount = parseFloat(amount);
      const ref = `WR-${new Date().toISOString().split('T')[0]}-${Date.now().toString().slice(-4)}`;
      
      // Create withdrawal request in money_requests table (withdrawal_requests is a view)
      const { data: inserted, error: insertError } = await supabase
        .from('approval_requests')
        .insert({
          department: employee?.department || 'General',
          type: 'Withdrawal Request',
          title: `Withdrawal Request - ${employee?.name || user?.email}`,
          description: `Withdrawal via ${channel} - Ref: ${ref}`,
          amount: withdrawalAmount,
          requestedby: user?.email || employee?.email || '',
          daterequested: new Date().toISOString().split('T')[0]!,
          priority: withdrawalAmount > 100000 ? 'High' : 'Medium',
           status: 'Pending Admin',
           approval_stage: 'pending_admin',
          finance_approved: false,
          admin_approved: false,
          requestedby_name: employee?.name || user?.email || 'Unknown',
          requestedby_position: employee?.position || 'Staff',
          disbursement_method: channel === 'MOBILE_MONEY' ? 'mobile_money' : channel === 'BANK' ? 'bank_transfer' : 'cash',
          disbursement_phone: channel === 'MOBILE_MONEY' ? mobileNumber : (employee?.phone || ''),
          disbursement_bank_name: channel === 'BANK' ? bankName : null,
          disbursement_account_number: channel === 'BANK' ? accountNumber : null,
          disbursement_account_name: channel === 'BANK' ? accountName : null,
          requires_three_approvals: withdrawalHighValueFlag(withdrawalAmount),
          details: {
            request_type: 'withdrawal',
            payment_channel: channel,
            user_id: user?.id,
            employee_id: employee?.id || null,
            employee_email: employee?.email || user?.email || null,
            ref: ref
          }
        })
        .select('id')
        .single();

      if (insertError) throw insertError;

      const autoEligible = channel === 'MOBILE_MONEY' && withdrawalAmount <= 500000 && inserted?.id;
      if (autoEligible) {
        setAutoReview('checking');
        setCompletedRef(ref);
        setCompletedAmount(withdrawalAmount);
        setStep('done');
        toast({
          title: 'Withdrawal Request Received',
          description: `Reference: ${ref}. Your request for UGX ${withdrawalAmount.toLocaleString()} will be processed as soon as possible.`,
          duration: 8000,
        });
        // The server starts the automatic review; we only watch the saved result.
        (async () => {
          for (let i = 0; i < 15; i++) {
            await new Promise((r) => setTimeout(r, 3000));
            const { data: row } = await (supabase as any).from('approval_requests')
              .select('status, rejection_reason, details').eq('id', inserted.id).maybeSingle();
            const st = String(row?.status || '');
            const decided = (row?.details as any)?.auto_review?.decision;
            if (st === 'Approved' || decided === 'approve') { setAutoReview('approved'); return; }
            if (st === 'Rejected') {
              setAutoReview('rejected');
              toast({ title: 'Withdrawal declined', description: row?.rejection_reason || 'This withdrawal could not be approved.', variant: 'destructive', duration: 10000 });
              return;
            }
            if (decided === 'manual') { setAutoReview('manual'); return; }
          }
          setAutoReview('manual');
        })().catch(() => setAutoReview('manual'));
        return;
      }
      
      setCompletedRef(ref);
      setCompletedAmount(withdrawalAmount);
      setStep('done');

      toast({
        title: "Withdrawal Request Submitted!",
        description: `Reference: ${ref}. Your request for UGX ${withdrawalAmount.toLocaleString()} has been submitted for Admin approval.`,
        duration: 8000,
      });
    } catch (error) {
      console.error('Error submitting withdrawal:', error);
      toast({
        title: "Error",
        description: (error as any)?.message || "Failed to submit withdrawal request. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setStep('amount');
    setAutoReview(null);
    setBankSubmitting(false);
    setAmount('');
    setChannel('CASH');
    setMobileNumber('');
    setBankName('');
    setAccountNumber('');
    setAccountName('');
    setBankBranch('');
    setPayoutMode('MOBILE');
    setBankSubmitted(false);
    setVerificationCode('');
    setCodeDelivery(null);
    setCompletedRef('');
    setCompletedAmount(0);
    setUseInstant(false);
    setInstantEligibility(null);
    setOverdraftAccepted(false);
    onOpenChange(false);
    refreshAccount();
  };

  const parsedAmount = amount ? parseFloat(amount) : 0;

  const getServiceFee = withdrawalServiceCharge;

  const bankFee = getServiceFee(parsedAmount);
  const bankTotal = parsedAmount + bankFee;
  const bankFieldsValid = Boolean(bankName.trim() && accountNumber.trim() && accountName.trim());
  const bankAmountValid = parsedAmount >= 2000 && bankTotal <= availableAmount;

  const handleBankDepositRequest = async () => {
    if (withdrawalStatus.disabled || isWalletFrozen) {
      toast({
        title: isWalletFrozen ? 'Wallet Frozen' : 'Withdrawals Disabled',
        description: isWalletFrozen
          ? (walletGuard.message || 'Checking your wallet status. Please try again shortly.')
          : (withdrawalStatus.reason || 'Withdrawals are temporarily paused.'),
        variant: 'destructive',
      });
      return;
    }
    if (!bankFieldsValid || !bankAmountValid) return;

    setBankSubmitting(true);
    try {
      await assertWalletWithdrawalAllowed(supabase, employee?.email || user?.email || '');
      const email = employee?.email || user?.email || '';
      const { data: unified } = await supabase.rpc('get_unified_user_id', { input_email: email });
      const ref = `BNK-${new Date().toISOString().split('T')[0]}-${Date.now().toString().slice(-5)}`;

      const { error } = await supabase.from('bank_deposit_requests' as any).insert({
        user_id: (unified as string | null) || user?.id || '',
        employee_email: email,
        employee_name: employee?.name || email,
        amount: parsedAmount,
        fee: bankFee,
        total_deducted: bankTotal,
        bank_name: bankName.trim(),
        branch: bankBranch.trim() || null,
        account_number: accountNumber.trim(),
        account_name: accountName.trim(),
        reference: ref,
        status: 'pending_admin',
      });
      if (error) throw error;

      setCompletedRef(ref);
      setCompletedAmount(parsedAmount);
      setBankSubmitted(true);
      setStep('done');
      toast({
        title: 'Bank Deposit Request Submitted',
        description: `Reference: ${ref}. Your request will be reviewed by an administrator, then finally approved and paid by the Managing Director.`,
        duration: 8000,
      });
    } catch (e: any) {
      console.error('Bank deposit request failed:', e);
      toast({
        title: 'Error',
        description: e?.message || 'Failed to submit bank deposit request.',
        variant: 'destructive',
      });
    } finally {
      setBankSubmitting(false);
    }
  };

  const instantMaxAmount = Number(instantEligibility?.max_instant_amount ?? 0);
  const instantUnavailable = eligibilityResolved && !eligibilityLoading && !instantEligibility?.eligible;
  const isCashRoundAmount = channel !== 'CASH' || parsedAmount % 500 === 0;
  const cleanMobile = mobileNumber.replace(/\s/g, '');
  const storedInstantPhone = (instantEligibility?.deposit_phone || employee?.phone || '').trim();
  const instantPhoneDisplay = storedInstantPhone || mobileNumber.trim();
  const needsInstantPhoneInput = Boolean(instantEligibility?.eligible && !storedInstantPhone);
  const isValidMobileNumber = isUgandanMobileNumber(cleanMobile);
  const isDisbursementValid = channel === 'CASH' || (channel === 'MOBILE_MONEY' && isValidMobileNumber) || (channel === 'BANK' && bankName && accountNumber && accountName);
  const isAmountValid = amount && bankTotal <= availableAmount && parsedAmount >= 2000 && isCashRoundAmount && !withdrawalStatus.disabled && !isWalletFrozen && isDisbursementValid;

  // Overdraft portion for instant withdrawal
  const odPortion = Math.max(0, parsedAmount - walletOnly);
  const walletPortion = parsedAmount - odPortion;
  const upfrontInterest = Math.round(odPortion * 0.005 * 100) / 100;
  const usesOverdraft = odPortion > 0 && usableOverdraft > 0;
  const overdraftBlocked = usesOverdraft && !overdraftAccepted;

  return (
    <>
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {step === 'verify' ? <ShieldCheck className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}
            {step === 'amount' && 'Request Withdrawal'}
            {step === 'verify' && 'Verify Withdrawal'}
            {step === 'done' && 'Request Submitted'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {step === 'verify' && walletGuard.message && (
            <Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertDescription>{walletGuard.message}</AlertDescription></Alert>
          )}
          {/* Step 1: Enter Amount */}
          {step === 'amount' && (
            <>
              <Alert>
                <AlertDescription className="text-xs">
                  Available Balance: <strong>{formatCurrency(availableAmount)}</strong>
                </AlertDescription>
              </Alert>

              <div className="space-y-4">
                {walletGuard.checking && <p role="status" className="text-sm text-muted-foreground">Checking wallet status…</p>}
                {walletGuard.message && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      {walletGuard.message}
                    </AlertDescription>
                  </Alert>
                )}
                {!isWalletFrozen && walletLockedAmount > 0 && (
                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      <strong>UGX {walletLockedAmount.toLocaleString()} of your wallet is temporarily locked.</strong>
                      <div className="text-xs mt-1">{walletLockedReason || 'Will be released once attendance records are fully entered.'}</div>
                      <div className="text-xs">You can still withdraw the unlocked portion{usableOverdraft > 0 ? ` and up to UGX ${usableOverdraft.toLocaleString()} from your overdraft` : ''}.</div>
                    </AlertDescription>
                  </Alert>
                )}
                {withdrawalStatus.disabled && !isWalletFrozen && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      <strong>Withdrawals are currently disabled.</strong>
                      {withdrawalStatus.reason && <> {withdrawalStatus.reason}</>}
                      {withdrawalStatus.until && (
                        <div className="text-xs mt-1">Available after: {new Date(withdrawalStatus.until).toLocaleString()}</div>
                      )}
                    </AlertDescription>
                  </Alert>
                )}

                <div className="space-y-2">
                  <Label htmlFor="amount">Amount (UGX)</Label>
                  <Input
                    id="amount"
                    type="number"
                    placeholder="Enter withdrawal amount"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    min="2000"
                    step="1"
                  />
                  {amount && parsedAmount < 2000 && (
                    <p className="text-sm text-destructive">Minimum withdrawal is UGX 2,000</p>
                  )}
                  {amount && parsedAmount > availableAmount && (
                    <p className="text-sm text-destructive">Amount is more than your available balance ({formatCurrency(availableAmount)})</p>
                  )}
                  {payoutMode === 'BANK' && (
                    <p className="text-xs text-muted-foreground">
                      Bank deposits have no maximum limit — you can request any amount up to your available balance.
                    </p>
                  )}
                </div>

                {/* Payout destination */}
                <div className="space-y-2">
                  <Label>Where should the money go?</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPayoutMode('MOBILE')}
                      className={`rounded-md border p-2 text-xs font-medium transition ${payoutMode === 'MOBILE' ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}
                    >
                      <Smartphone className="h-4 w-4 mx-auto mb-1" />
                      Mobile Money
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayoutMode('BANK')}
                      className={`rounded-md border p-2 text-xs font-medium transition ${payoutMode === 'BANK' ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}
                    >
                      <Landmark className="h-4 w-4 mx-auto mb-1" />
                      Bank Deposit
                    </button>
                  </div>
                </div>

                {payoutMode === 'BANK' && (
                  <div className="space-y-3 rounded-md border p-3">
                    <div className="space-y-2">
                      <Label htmlFor="bank-name">Bank</Label>
                      <Input
                        id="bank-name"
                        list="ug-banks"
                        placeholder="Select or type your bank"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                      />
                      <datalist id="ug-banks">
                        {UG_BANKS.map((b) => <option key={b} value={b} />)}
                      </datalist>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="bank-branch">Branch (optional)</Label>
                      <Input id="bank-branch" placeholder="e.g. Kasese" value={bankBranch} onChange={(e) => setBankBranch(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="bank-account-number">Account Number</Label>
                      <Input id="bank-account-number" inputMode="numeric" placeholder="Your bank account number" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="bank-account-name">Account Name</Label>
                      <Input id="bank-account-name" placeholder="Name on the account" value={accountName} onChange={(e) => setAccountName(e.target.value)} />
                    </div>
                    {parsedAmount >= 2000 && (
                      <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                        <div className="flex justify-between"><span>Deposit amount</span><span>UGX {parsedAmount.toLocaleString()}</span></div>
                        <div className="flex justify-between"><span>Service fee</span><span>UGX {bankFee.toLocaleString()}</span></div>
                        <div className="flex justify-between font-semibold border-t border-amber-200 pt-1"><span>Total deducted</span><span>UGX {bankTotal.toLocaleString()}</span></div>
                        {bankTotal > availableAmount && (
                          <p className="text-destructive">Insufficient available balance for this deposit plus fee.</p>
                        )}
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Bank deposits are reviewed by an administrator and then finally approved and paid by the Managing Director. Money is deducted only when marked as paid.
                    </p>
                  </div>
                )}

                {payoutMode === 'MOBILE' && (
                  <div className="space-y-2">
                    {parsedAmount >= 2000 && (
                      <div className="border-y py-3 text-sm space-y-2">
                        <div className="flex justify-between"><span className="text-muted-foreground">Service charge</span><span>UGX {bankFee.toLocaleString()}</span></div>
                        <div className="flex justify-between font-semibold"><span>Total wallet deduction</span><span>UGX {bankTotal.toLocaleString()}</span></div>
                        {bankTotal > availableAmount && <p className="text-destructive">Insufficient balance for the amount and service charge.</p>}
                      </div>
                    )}
                    <Label htmlFor="withdraw-mobile-number">Mobile Money Number</Label>
                    <Input
                      id="withdraw-mobile-number"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      placeholder="07XXXXXXXX or 2567XXXXXXXX"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                    />
                    {mobileNumber && !isValidMobileNumber && (
                      <p className="text-sm text-destructive">Enter a valid MTN or Airtel mobile money number.</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Every withdrawal is approved by Admin, then Finance releases the payment. Finance chooses how it is paid and may pay it in parts.
                    </p>
                  </div>
                )}

                <div className="flex justify-end space-x-2">
                  <Button type="button" variant="outline" onClick={handleClose} disabled={instantLoading}>
                    Cancel
                  </Button>
                  {payoutMode === 'BANK' && (
                    <Button
                      type="button"
                      onClick={handleBankDepositRequest}
                      disabled={bankSubmitting || withdrawalStatus.disabled || isWalletFrozen || !bankFieldsValid || !bankAmountValid}
                    >
                      {bankSubmitting ? (
                        <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Submitting...</>
                      ) : (
                        <><Landmark className="h-4 w-4 mr-1" /> Submit Bank Deposit</>
                      )}
                    </Button>
                  )}
                  {payoutMode === 'MOBILE' && (
                    <Button
                      type="button"
                      onClick={() => handleAmountSubmit({ preventDefault() {} } as React.FormEvent)}
                      disabled={sendingCode || !isAmountValid}
                    >
                      {sendingCode ? (
                        <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Sending code...</>
                      ) : (
                        <>Request Withdrawal</>
                      )}
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Step 2: Enter Verification Code */}
          {step === 'verify' && (
            <div className="space-y-4">
              <Alert>
                <ShieldCheck className="h-4 w-4" />
                <AlertDescription>
                  {codeSentNote
                    ? codeSentNote
                    : codeDelivery === 'email'
                    ? `A 5-digit verification code has been sent to your email (${employee?.email || user?.email}).`
                    : `A 5-digit verification code has been sent to your phone${employee?.phone ? ` (****${employee.phone.slice(-4)})` : ''}.`}
                  <br />
                  <span className="text-xs text-muted-foreground">
                    Amount: <strong>{formatCurrency(parseFloat(amount))}</strong>
                  </span>
                </AlertDescription>
              </Alert>

              <div className="flex flex-col items-center gap-4">
                <Label>Enter 5-digit verification code</Label>
                <InputOTP
                  maxLength={5}
                  value={verificationCode}
                  onChange={setVerificationCode}
                >
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                  </InputOTPGroup>
                </InputOTP>
              </div>

              <div className="flex items-center justify-between">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => generateAndSendCode(true)}
                  disabled={sendingCode}
                >
                  {sendingCode ? 'Resending...' : 'Resend Code'}
                </Button>
              </div>

              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => { setStep('amount'); setVerificationCode(''); }}>
                  Back
                </Button>
                <Button
                  onClick={handleVerifyAndWithdraw}
                  disabled={loading || isWalletFrozen || verificationCode.length !== 5}
                >
                  {loading ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Submitting...</>
                  ) : (
                    'Submit for Approval'
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Submitted for Approval */}
          {step === 'done' && (
            <div className="space-y-4 text-center">
              {bankSubmitted ? (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <Landmark className="h-10 w-10 text-blue-600 mx-auto mb-2" />
                  <h3 className="font-bold text-blue-800">Bank Deposit Request Submitted</h3>
                  <p className="text-sm text-blue-700 mt-1">Reference: <strong>{completedRef}</strong></p>
                  <p className="text-lg font-bold text-blue-800 mt-2">{formatCurrency(completedAmount)}</p>
                  <p className="text-xs text-blue-600 mt-2">
                    🏦 To {bankName} — A/C {accountNumber} ({accountName}).
                  </p>
                  <p className="text-xs text-blue-600 mt-1">
                    An administrator will review it, then the Managing Director gives final approval and marks it paid. Money (plus the service fee) is deducted only at that point.
                  </p>
                </div>
              ) : useInstant ? (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <CheckCircle2 className="h-10 w-10 text-green-600 mx-auto mb-2" />
                  <h3 className="font-bold text-green-800">Instant Withdrawal Sent! 🎉</h3>
                  <p className="text-sm text-green-700 mt-1">
                    Reference: <strong>{completedRef}</strong>
                  </p>
                  <p className="text-lg font-bold text-green-800 mt-2">
                    {formatCurrency(completedAmount)}
                  </p>
                  <p className="text-xs text-green-600 mt-2">
                    💸 Money has been sent directly to your mobile money number. No approval was needed!
                  </p>
                </div>
              ) : (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <Clock className="h-10 w-10 text-amber-600 mx-auto mb-2" />
                  <h3 className="font-bold text-amber-800">{autoReview === 'checking' ? 'Withdrawal Request Received' : autoReview === 'approved' ? 'Withdrawal Approved' : autoReview === 'rejected' ? 'Withdrawal Declined' : 'Withdrawal Submitted for Approval'}</h3>
                  <p className="text-sm text-amber-700 mt-1">
                    Reference: <strong>{completedRef}</strong>
                  </p>
                  <p className="text-lg font-bold text-amber-800 mt-2">
                    {formatCurrency(completedAmount)}
                  </p>
                  {autoReview && autoReview !== 'manual' ? (
                  <p className="text-xs text-amber-600 mt-2">
                    {autoReview === 'checking' ? 'Your request will be processed as soon as possible.' : autoReview === 'approved' ? 'Approved automatically. The money is being sent to your mobile money number; you will receive an SMS.' : 'This withdrawal could not be approved. You will receive an SMS with the reason.'}
                  </p>
                  ) : (<>
                  <p className="text-xs text-amber-600 mt-2">
                    {completedAmount > 100000 
                      ? '⚡ This requires 3 admin approvals + finance approval'
                      : '⚡ This requires admin approval + finance approval'}
                  </p>
                  <p className="text-xs text-amber-600 mt-1">
                    You will receive an SMS once approved. Money will NOT be deducted until fully approved.
                  </p>
                  </>)}
                </div>
              )}

              <div className="flex justify-center gap-3">
                <Button variant="outline" onClick={handleClose}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>

    <AlertDialog open={showInstantConfirm} onOpenChange={setShowInstantConfirm}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-green-600" /> Confirm Instant Withdrawal
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 pt-2">
              <p>Please review the details below before proceeding. This action cannot be undone.</p>
              <div className="rounded-lg border bg-muted/40 p-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount</span>
                  <span className="font-bold text-foreground">UGX {parsedAmount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Sending to</span>
                  <span className="font-medium text-foreground">{instantPhoneDisplay || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Method</span>
                  <span className="font-medium text-foreground">Mobile Money (Instant)</span>
                </div>
                  {parsedAmount >= 500 && (() => {
                    const fee = parsedAmount <= 60_000 ? 1_600
                      : parsedAmount <= 500_000 ? 2_200
                      : parsedAmount <= 1_000_000 ? 2_500
                      : 2_900;
                    return (
                      <>
                        <div className="flex justify-between text-amber-700">
                          <span>Service fee</span>
                          <span className="font-medium">UGX {fee.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between border-t pt-2">
                          <span className="text-muted-foreground">Total deducted</span>
                          <span className="font-bold text-foreground">UGX {(parsedAmount + fee).toLocaleString()}</span>
                        </div>
                      </>
                    );
                  })()}
              </div>
              {parsedAmount > 100000 ? (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                  ⚠️ Amounts above UGX 100,000 require admin + finance approval before payout.
                </p>
              ) : (
                <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded p-2">
                  ✅ This will be sent immediately to the mobile money number above.
                </p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={instantLoading}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={instantLoading}
            onClick={(e) => {
              e.preventDefault();
              setShowInstantConfirm(false);
              handleInstantWithdraw();
            }}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {instantLoading ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Processing...</>
            ) : (
              <>Yes, Send Now</>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
};
