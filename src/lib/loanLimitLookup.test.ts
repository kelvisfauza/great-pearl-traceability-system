import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookupLoanLimit } from './loanLimitLookup';

test('employees without a saved email never trigger an edge request', async () => {
  for (const email of [undefined, null, '', '   ']) {
    let calls = 0;
    const result = await lookupLoanLimit({ email: email! }, async () => {
      calls++;
      return { data: { loan_limit: 30000 }, error: null };
    });
    assert.equal(calls, 0);
    assert.equal(result.data, null);
    assert.ok(result.error);
  }
});

test('a valid employee email is trimmed and submitted explicitly', async () => {
  const bodies: unknown[] = [];
  const result = await lookupLoanLimit({ email: ' staff@example.com ' }, async (body) => {
    bodies.push(body);
    return { data: { loan_limit: 30000 }, error: null };
  });
  assert.deepEqual(bodies, [{ employee_email: 'staff@example.com' }]);
  assert.equal(result.data.loan_limit, 30000);
  assert.equal(result.error, null);
});

test('failed business responses cannot be displayed as an assessed limit', async () => {
  const result = await lookupLoanLimit({ email: 'staff@example.com' }, async () => ({
    data: { ok: false, error: 'Employee not found' }, error: null,
  }));
  assert.equal(result.data, null);
  assert.equal(result.error?.message, 'Employee not found');
});

test('transport failures return an unavailable result rather than breaking the page', async () => {
  const result = await lookupLoanLimit({ email: 'staff@example.com' }, async () => { throw new Error('offline'); });
  assert.equal(result.data, null);
  assert.ok(result.error);
});