// Rules for the outgoing-message checker. Pure: no network or database.

/** Hours within which the same text to the same phone counts as a repeat. */
export const REPEAT_WINDOW_HOURS = 20;

/** Codes and verifications are meant to repeat; never block them. */
const REPEAT_EXEMPT = new Set([
  'otp', 'verification', 'verification_code', 'login_code', 'login_verification', 'twofa', '2fa',
  'withdrawal_otp', 'withdrawal_verification', 'email_verification', 'vault_reset_code',
  'admin_wallet_otp', 'admin_approval_code', 'qr_access_otp',
  // A call is a new event every time: the same colleague may ring twice in a day.
  'incoming_call', 'missed_call',
]);

export function normalizeType(t?: string | null): string {
  return (t || '').toLowerCase().replace(/^source:/, '').replace(/^tx:/, '').replace(/-/g, '_').trim();
}

export function isRepeatExempt(type?: string | null): boolean {
  return REPEAT_EXEMPT.has(normalizeType(type)) || REPEAT_EXEMPT.has((type || '').toLowerCase());
}

/** Same wording ignoring case, spacing and punctuation; numbers are kept so new amounts are new messages. */
export function repeatKey(text?: string | null): string {
  return (text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function isRepeat(message: string, type: string | null | undefined, recent: Array<{ message_content: string | null }>): boolean {
  if (isRepeatExempt(type)) return false;
  const key = repeatKey(message);
  if (!key) return false;
  return recent.some(r => repeatKey(r.message_content) === key);
}

/** Owner's choice (9 Dec 2026): only money received/paid and company announcements may use BulkSMS. */
export const BULKSMS_TYPES = new Set([
  'loan_repayment', 'loan_recovery', 'loan_disbursed', 'loan_paid_off', 'guarantor_recovery',
  'overtime_reward', 'overtime_award', 'per_diem_award', 'per_diem', 'perdiem',
  'salary_credited', 'wallet_deposit_credited', 'payment_receipt', 'investment_confirmation', 'bank_deposit_approved',
  'admin_wallet_operation', 'admin_wallet_operation_failed',
  'service_provider_payment', 'provider_payment', 'meal_disbursement', 'meal_payment',
  'company_broadcast',
]);

export function usesBulkSms(type?: string | null): boolean {
  return BULKSMS_TYPES.has((type || '').toLowerCase()) || BULKSMS_TYPES.has(normalizeType(type));
}

/** Codes and money messages always go through; the AI may never block them. */
export function isAiBlockExempt(type?: string | null): boolean {
  return isRepeatExempt(type) || usesBulkSms(type);
}
