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

export function whatsappNumber(phone: string): string | null {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '256' + d.slice(1);
  else if (d.length === 9) d = '256' + d;
  return /^256\d{9}$/.test(d) ? d : null;
}

export function yoolaWhatsAppAccepted(ok: boolean, body: any): boolean {
  return ok && body?.status === 'success' && Number(body?.successful) > 0;
}
