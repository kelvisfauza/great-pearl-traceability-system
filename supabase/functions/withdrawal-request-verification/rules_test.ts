import { assertEquals, assertMatch } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { codeSentMessage, deliverWithdrawalCodeAgain, deliverWithdrawalCode, whatsappNumber, withdrawalCodeSms, yoolaWhatsAppAccepted } from './rules.ts';

Deno.test('withdrawal code SMS contains the code, expiry and sharing warning', () => {
  const message = withdrawalCodeSms('Alex Tumwine', '12345');
  assertMatch(message, /Withdrawal code: 12345/);
  assertMatch(message, /Valid for 10 minutes/);
  assertMatch(message, /Do not share/);
});

Deno.test('accepted SMS returns immediately without waiting for email', async () => {
  let emailCalls = 0;
  const result = await deliverWithdrawalCode(
    async () => true,
    async () => { emailCalls++; return true; },
  );
  assertEquals(result, { ok: true, channel: 'sms' });
  assertEquals(emailCalls, 0);
});

Deno.test('failed SMS falls back to email', async () => {
  const result = await deliverWithdrawalCode(async () => false, async () => true);
  assertEquals(result, { ok: true, channel: 'email' });
});

Deno.test('failed SMS and email report no delivery', async () => {
  const result = await deliverWithdrawalCode(async () => false, async () => false);
  assertEquals(result, { ok: false, channel: null });
});

Deno.test('accepted WhatsApp is tried first and skips SMS and email', async () => {
  let others = 0;
  const result = await deliverWithdrawalCode(async () => { others++; return true; }, async () => { others++; return true; }, async () => true);
  assertEquals(result, { ok: true, channel: 'whatsapp' });
  assertEquals(others, 0);
});

Deno.test('failed WhatsApp falls back to SMS', async () => {
  const result = await deliverWithdrawalCode(async () => true, async () => true, async () => false);
  assertEquals(result, { ok: true, channel: 'sms' });
});

Deno.test('Uganda numbers are normalised for WhatsApp', () => {
  assertEquals(whatsappNumber('0781 121639'), '256781121639');
  assertEquals(whatsappNumber('+256781121639'), '256781121639');
  assertEquals(whatsappNumber('12345'), null);
});

Deno.test('Yoola WhatsApp counts only real successful sends', () => {
  assertEquals(yoolaWhatsAppAccepted(true, { status: 'success', successful: 1 }), true);
  assertEquals(yoolaWhatsAppAccepted(true, { status: 'success', successful: 0 }), false);
  assertEquals(yoolaWhatsAppAccepted(false, { status: 'success', successful: 1 }), false);
});

Deno.test('a repeat request sends by text and email together, without WhatsApp', async () => {
  let sms = 0;
  let email = 0;
  const result = await deliverWithdrawalCodeAgain(async () => { sms++; return true; }, async () => { email++; return true; });
  assertEquals(result, { ok: true, channel: 'sms_email' });
  assertEquals([sms, email], [1, 1]);
  assertEquals(await deliverWithdrawalCodeAgain(async () => false, async () => true), { ok: true, channel: 'email' });
  assertEquals(await deliverWithdrawalCodeAgain(async () => true, async () => false), { ok: true, channel: 'sms' });
  assertEquals(await deliverWithdrawalCodeAgain(async () => false, async () => false), { ok: false, channel: null });
});

Deno.test('the message names where the code really went', () => {
  assertEquals(codeSentMessage('whatsapp', false), 'Withdrawal code sent to your WhatsApp.');
  assertMatch(codeSentMessage('sms_email', true), /text message and to your email/);
  assertMatch(codeSentMessage('email', true), /text message could not be sent/);
});
