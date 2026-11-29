import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patriciaSalaryTotals, linkedPatriciaSalaryTotals, type CookingSalaryRequest, kampalaDate, PATRICIA_MONTHLY_CAP, PATRICIA_INSTALMENT } from './patriciaSalary';

test('Patricia monthly salary is capped at UGX 200,000', () => {
  assert.equal(PATRICIA_MONTHLY_CAP, 200000);
  assert.deepEqual(patriciaSalaryTotals([50000, 50000, 50000, 50000]), { paid: 200000, outstanding: 0, remainingInstalments: 0 });
  assert.throws(() => patriciaSalaryTotals([50000, 50000, 50000, 50000, 50000]));
});
test('Patricia instalments must be exactly UGX 50,000', () => {
  assert.equal(PATRICIA_INSTALMENT, 50000);
  assert.throws(() => patriciaSalaryTotals([40000]));
});
test('paid and outstanding totals reflect recorded instalments only', () => {
  assert.deepEqual(patriciaSalaryTotals([]), { paid: 0, outstanding: 200000, remainingInstalments: 4 });
  assert.deepEqual(patriciaSalaryTotals([50000, 50000]), { paid: 100000, outstanding: 100000, remainingInstalments: 2 });
});
test('salary calendar uses the Kampala date at UTC month boundaries', () => {
  assert.equal(kampalaDate(new Date('2026-11-30T22:00:00Z')), '2026-12-01');
});

const cooking = (overrides: Partial<CookingSalaryRequest> = {}): CookingSalaryRequest => ({
  id: 'paid-cooking', invoice_number: 'SVC-20261123-3135', paper_document_number: null,
  request_type: 'service_provider', description: 'Cooking food', status: 'paid', requested_amount: 103000,
  recorded_paid_amount: 103000, salary_amount: 100000, charge_amount: 3000,
  paid_salary_amount: 100000, payment_references: ['GSP-paid'], last_paid_at: '2026-11-26', needs_review: false, ...overrides,
});
test('paid UGX 103,000 cooking request counts UGX 100,000 salary, not UGX 3,000 charges', () => {
  const totals = linkedPatriciaSalaryTotals([], [cooking()]);
  assert.equal(totals.paid, 100000);
  assert.equal(totals.outstanding, 100000);
  assert.equal(totals.remainingInstalments, 2);
});
test('pending UGX 52,000 cooking request adds no paid salary or charges', () => {
  const totals = linkedPatriciaSalaryTotals([], [cooking({ id: 'pending', status: 'awaiting_finance', requested_amount: 52000, salary_amount: 50000, charge_amount: 2000, recorded_paid_amount: 0, paid_salary_amount: 0, payment_references: [] })]);
  assert.equal(totals.paid, 0);
  assert.equal(totals.outstanding, 200000);
});
test('a vendor source and matching manual reference count only once', () => {
  const totals = linkedPatriciaSalaryTotals([{ amount: 50000, payment_reference: ' gsp-PAID ' }], [cooking(), cooking()]);
  assert.equal(totals.paid, 100000);
});
test('manual salary plus vendor salary leaves only the remaining allowance', () => {
  const totals = linkedPatriciaSalaryTotals([{ amount: 50000, payment_reference: 'cash-receipt' }], [cooking()]);
  assert.equal(totals.paid, 150000);
  assert.equal(totals.outstanding, 50000);
});
test('older cooking payments with an unconfirmed salary split do not silently become salary', () => {
  const totals = linkedPatriciaSalaryTotals([], [cooking({ id: 'legacy', recorded_paid_amount: 80000, salary_amount: null, charge_amount: null, paid_salary_amount: 0, needs_review: true })]);
  assert.equal(totals.paid, 0);
  assert.equal(totals.outstanding, 200000);
});