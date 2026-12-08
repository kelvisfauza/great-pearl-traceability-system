import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kampalaToday, readGrnSettlementResult } from './grnSettlement';

const ok = { ok: true, payment: { id: 'p1' }, lot: { id: 'l1', payment_status: 'FULLY_PAID', balance_ugx: '0.00000' } };
test('accepts a fully settled posting', () => assert.equal(readGrnSettlementResult(ok).payment.id, 'p1'));
test('surfaces refusals such as already settled', () =>
  assert.throws(() => readGrnSettlementResult({ ok: false, code: 'ALREADY_SETTLED', error: 'already has a recorded payment' }), /already has/));
test('rejects a posting that left a balance due', () =>
  assert.throws(() => readGrnSettlementResult({ ...ok, lot: { id: 'l1', payment_status: 'UNPAID', balance_ugx: 5000 } })));
test('uses the Uganda calendar day', () => assert.equal(kampalaToday(new Date('2026-12-08T22:30:00Z')), '2026-12-09'));
