import { assertEquals } from 'jsr:@std/assert';
import { availableForCurrentRequest, evaluateWithdrawalAutoApproval as ev, isUnconfirmedPoints, latestSalaryPay, salaryAutoRoom, salaryStillHeld } from './withdrawal-auto-approval.ts';
const base = { amount: 20000, fee: 1600, channel: 'MOBILE_MONEY', walletBalance: 50000, availableBalance: 50000, recentTransferIn: 0, recentUnconfirmedPoints: 0, otherWithdrawalsToday: 0, automaticWithdrawalsToday: 0, payoutBalance: 100000, payoutFee: 1600, walletFrozen: false };
Deno.test('clean small withdrawal is approved', () => assertEquals(ev(base).decision, 'approve'));
Deno.test('current request is not counted twice against its own balance', () => {
  const available = availableForCurrentRequest(4980, 15000);
  assertEquals(available, 19980);
  assertEquals(ev({ ...base, amount: 15000, walletBalance: 19980, availableBalance: available }).decision, 'approve');
});
Deno.test('money from a fellow employee is rejected', () => assertEquals(ev({ ...base, walletBalance: 25000, availableBalance: 25000, recentTransferIn: 20000 }).decision, 'reject'));
Deno.test('transfer not needed for this amount is fine', () => assertEquals(ev({ ...base, recentTransferIn: 5000 }).decision, 'approve'));
Deno.test('overdraft-funded goes to normal approval', () => assertEquals(ev({ ...base, walletBalance: 10000, availableBalance: 10000 }).decision, 'manual'));
Deno.test('second automatic withdrawal in a day goes to normal approval and is watched', () => {
  const d = ev({ ...base, otherWithdrawalsToday: 1, automaticWithdrawalsToday: 1 }); assertEquals(d.decision, 'manual'); assertEquals(d.watch, true);
});
Deno.test('an admin-approved withdrawal does not use the automatic daily allowance', () => {
  const d = ev({ ...base, otherWithdrawalsToday: 1, automaticWithdrawalsToday: 0 });
  assertEquals(d.decision, 'approve');
  assertEquals(d.watch, true);
});
Deno.test('unconfirmed points needed goes to normal approval', () => assertEquals(ev({ ...base, walletBalance: 25000, availableBalance: 25000, recentUnconfirmedPoints: 10000 }).decision, 'manual'));
Deno.test('signed in 2 days ago is approved', () => assertEquals(ev({ ...base, employeeActive: true, daysSinceLastWork: 2 }).decision, 'approve'));
Deno.test('no work activity for over 3 days goes to normal approval', () => assertEquals(ev({ ...base, employeeActive: true, daysSinceLastWork: 4 }).decision, 'manual'));
Deno.test('never worked goes to normal approval', () => assertEquals(ev({ ...base, daysSinceLastWork: null }).decision, 'manual'));
Deno.test('on leave goes to normal approval', () => assertEquals(ev({ ...base, onLeave: true }).decision, 'manual'));
Deno.test('suspended or inactive goes to normal approval', () => {
  assertEquals(ev({ ...base, suspended: true }).decision, 'manual');
  assertEquals(ev({ ...base, employeeActive: false }).decision, 'manual');
});
Deno.test('admin limit of 50,000 approves 40,000', () => assertEquals(ev({ ...base, amount: 40000, walletBalance: 60000, availableBalance: 60000, limit: 50000 }).decision, 'approve'));
Deno.test('admin limit of 10,000 sends 20,000 to normal approval', () => assertEquals(ev({ ...base, limit: 10000 }).decision, 'manual'));
Deno.test('two per day allowed: second automatic withdrawal approved', () => assertEquals(ev({ ...base, otherWithdrawalsToday: 1, automaticWithdrawalsToday: 1, maxPerDay: 2 }).decision, 'approve'));
Deno.test('exactly 30,000 (charge excluded) is approved', () => assertEquals(ev({ ...base, amount: 30000, fee: 1600, walletBalance: 40000, availableBalance: 40000, limit: 30000 }).decision, 'approve'));
Deno.test('30,001 goes to normal approval', () => assertEquals(ev({ ...base, amount: 30001, walletBalance: 40000, availableBalance: 40000, limit: 30000 }).decision, 'manual'));
Deno.test('only short GosentePay money gives the single funding reason (waits for funding)', () => {
  const d = ev({ ...base, payoutBalance: 10000 });
  assertEquals(d.decision, 'manual'); assertEquals(d.reasons, ['Not enough money on GosentePay']);
});
Deno.test('short GosentePay plus another problem does not wait for funding', () => {
  assertEquals(ev({ ...base, payoutBalance: 10000, onLeave: true }).reasons.length, 2);
});
Deno.test('locked wallet money is not paid automatically', () => {
  const d = ev({ ...base, amount: 21000, walletBalance: 49515, availableBalance: 49515, lockedAmount: 176984 });
  assertEquals(d.decision, 'manual');
  assertEquals(d.reasons, ['Part of the wallet is locked and the unlocked part cannot cover the amount and charge']);
});
Deno.test('unlocked part that covers amount and charge is still approved', () =>
  assertEquals(ev({ ...base, walletBalance: 50000, availableBalance: 50000, lockedAmount: 20000 }).decision, 'approve'));
Deno.test('an approved Christmas gift counts as confirmed money', () =>
  assertEquals(isUnconfirmedPoints({ entry_type: 'BONUS', metadata: { type: 'christmas_wallet_gift', treasury_account: 'general', gift_award_id: 'g1' } }), false));
Deno.test('other bonuses and loyalty rewards stay unconfirmed', () => {
  assertEquals(isUnconfirmedPoints({ entry_type: 'BONUS', metadata: { description: 'Bonus' } }), true);
  assertEquals(isUnconfirmedPoints({ entry_type: 'LOYALTY_REWARD', metadata: null }), true);
  assertEquals(isUnconfirmedPoints({ entry_type: 'BONUS', metadata: { type: 'christmas_wallet_gift' } }), true);
  assertEquals(isUnconfirmedPoints({ entry_type: 'DEPOSIT', metadata: null }), false);
});

// Salary rule (owner, 23 Dec 2026): up to 50% of a salary already in the wallet goes out without approval.
const paid = { ...base, walletBalance: 285000, availableBalance: 285000, payoutBalance: 500000, limit: 30000 };
const NOW = Date.parse('2026-12-23T10:00:00Z');
const sal = (amount: number, at: string, id = 'a') => ({ amount, source_category: 'SALARY', reference: `SAL-${id}`, created_at: at });
Deno.test('half of a 285,000 salary (142,500) is approved without approval', () =>
  assertEquals(ev({ ...paid, amount: 142500, salaryRoom: salaryAutoRoom(285000, 50, 0), salaryHeld: 285000 }).decision, 'approve'));
Deno.test('one shilling above half the salary goes to normal approval', () =>
  assertEquals(ev({ ...paid, amount: 142501, salaryRoom: salaryAutoRoom(285000, 50, 0), salaryHeld: 285000 }).decision, 'manual'));
Deno.test('the 50% is counted across the month: earlier automatic [REDACTED]als use it up', () => {
  assertEquals(salaryAutoRoom(285000, 50, 100000), 42500);
  assertEquals(ev({ ...paid, amount: 42500, salaryRoom: 42500, salaryHeld: 185000 }).decision, 'approve');
  assertEquals(ev({ ...paid, amount: 50000, salaryRoom: 42500, salaryHeld: 185000 }).decision, 'manual');
  assertEquals(salaryAutoRoom(285000, 50, 200000), 0);
});
Deno.test('no salary paid: amounts above 30,000 still need approval', () =>
  assertEquals(ev({ ...paid, amount: 100000 }).decision, 'manual'));
Deno.test('salary already spent: the allowance does not cover other wallet money', () =>
  assertEquals(ev({ ...paid, amount: 100000, salaryRoom: 142500, salaryHeld: 20000 }).decision, 'manual'));
Deno.test('small [REDACTED]als keep working when the salary allowance is used up', () =>
  assertEquals(ev({ ...paid, amount: 30000, salaryRoom: 0, salaryHeld: 0 }).decision, 'approve'));
Deno.test('salary rule keeps the other checks: leave, frozen wallet, locked money, one per day', () => {
  const big = { ...paid, amount: 100000, salaryRoom: 142500, salaryHeld: 285000 };
  assertEquals(ev({ ...big, onLeave: true }).decision, 'manual');
  assertEquals(ev({ ...big, walletFrozen: true }).decision, 'manual');
  assertEquals(ev({ ...big, lockedAmount: 250000 }).decision, 'manual');
  assertEquals(ev({ ...big, otherWithdrawalsToday: 1, automaticWithdrawalsToday: 1 }).decision, 'manual');
  assertEquals(ev({ ...big, walletBalance: 110000, availableBalance: 110000, recentTransferIn: 50000 }).decision, 'reject');
});
Deno.test('salary advances are not salary; only payroll salaries count', () => {
  assertEquals(latestSalaryPay([{ amount: 50000, source_category: 'SALARY', reference: 'SALARY-ADVANCE-x', created_at: '2026-12-20T08:00:00Z' }], NOW), null);
  assertEquals(latestSalaryPay([sal(285000, '2026-12-22T15:17:00Z')], NOW), { total: 285000, since: '2026-12-22T15:17:00Z' });
});
Deno.test('last month and this month released together count as one pay; an old month does not', () => {
  assertEquals(latestSalaryPay([sal(280000, '2026-12-22T15:00:00Z', 'nov'), sal(285000, '2026-12-22T15:17:00Z', 'dec')], NOW)?.total, 565000);
  assertEquals(latestSalaryPay([sal(280000, '2026-11-27T06:00:00Z', 'nov'), sal(285000, '2026-12-22T15:17:00Z', 'dec')], NOW)?.total, 285000);
});
Deno.test('the allowance ends 31 days after the pay', () =>
  assertEquals(latestSalaryPay([sal(285000, '2026-11-20T06:00:00Z')], NOW), null));
Deno.test('salary still in the wallet falls with every later debit, advance recovery included', () => {
  const at = '2026-12-22T15:16:44Z';
  assertEquals(salaryStillHeld([{ amount: -50000, source_category: 'SALARY_ADVANCE', reference: 'SALADV-1', created_at: at }, sal(371000, at)]), 321000);
  assertEquals(salaryStillHeld([sal(371000, at), { amount: -400000, source_category: 'WITHDRAWAL', reference: 'w', created_at: '2026-12-22T16:00:00Z' },
    { amount: 90000, source_category: 'BONUS', reference: 'b', created_at: '2026-12-22T17:00:00Z' }]), 0);
});
