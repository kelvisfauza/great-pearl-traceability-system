export function withdrawalCodeSms(firstName: string, code: string): string {
  const safeName = firstName.trim().split(/\s+/)[0] || 'Employee';
  return `${safeName} - Great Agro Coffee\nWithdrawal code: ${code}\nValid for 10 minutes. Do not share.`;
}

type DeliveryAttempt = () => Promise<boolean>;

/** SMS is primary; the slower email service is only a fallback. */
export async function deliverWithdrawalCode(sendSms: DeliveryAttempt, sendEmail: DeliveryAttempt, sendWhatsApp?: DeliveryAttempt) {
  if (sendWhatsApp && await sendWhatsApp()) return { ok: true as const, channel: 'whatsapp' as const };
  if (await sendSms()) return { ok: true as const, channel: 'sms' as const };
  if (await sendEmail()) return { ok: true as const, channel: 'email' as const };
  return { ok: false as const, channel: null };
}

/** A repeat after a code did not arrive skips WhatsApp and uses text and email together, so one silent channel cannot hide it. */
export async function deliverWithdrawalCodeAgain(sendSms: DeliveryAttempt, sendEmail: DeliveryAttempt) {
  const [sms, email] = await Promise.all([sendSms(), sendEmail()]);
  if (sms && email) return { ok: true as const, channel: 'sms_email' as const };
  if (sms) return { ok: true as const, channel: 'sms' as const };
  if (email) return { ok: true as const, channel: 'email' as const };
  return { ok: false as const, channel: null };
}

export function codeSentMessage(channel: 'whatsapp' | 'sms' | 'email' | 'sms_email', again: boolean): string {
  if (channel === 'whatsapp') return 'Withdrawal code sent to your WhatsApp.';
  if (channel === 'sms_email') return 'A new code was sent by text message and to your email.';
  if (channel === 'sms') return again ? 'A new code was sent by text message. The email could not be sent.' : 'Withdrawal code sent to your phone.';
  return again ? 'A new code was sent to your email. The text message could not be sent.' : 'SMS failed, so the code was sent to your email.';
}

export function whatsappNumber(phone: string): string | null {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '256' + d.slice(1);
  else if (d.length === 9) d = '256' + d;
  return /^256\d{9}$/.test(d) ? d : null;
}

export function yoolaWhatsAppAccepted(ok: boolean, body: any): boolean {
  return ok && body?.status === 'success' && Number(body?.successful) > 0;
}
