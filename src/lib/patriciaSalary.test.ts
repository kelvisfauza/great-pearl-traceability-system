import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patriciaSalaryTotals, kampalaDate, PATRICIA_MONTHLY_CAP, PATRICIA_INSTALMENT } from './patriciaSalary';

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