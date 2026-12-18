import { it } from 'node:test';
import assert from 'node:assert/strict';
import { emptyVendorFilters, filterVendorStatement, vendorStatementRecords, vendorStatementTotals } from './vendorStatement';

const rows = vendorStatementRecords([
  { id: '1', created_at: '2026-11-30T21:30:00Z', description: 'Cooking food', status: 'paid', request_type: 'service_provider', requested_amount: 52000, approved_amount: 52000, paid_amount: 52000, admin_approved_by_name: 'Fauza' },
  { id: '2', created_at: '2026-11-30T09:00:00Z', description: 'Meat', status: 'awaiting_finance', request_type: 'meal_plan', requested_amount: 28000, approved_amount: 28000, paid_amount: 10000 },
  { id: '3', created_at: '2026-11-29T09:00:00Z', description: 'Salt', status: 'rejected', request_type: 'meal_plan', approved_amount: 1000 },
], [
  { id: '4', created_at: '2026-11-28T09:00:00Z', amount: 50000, withdraw_charge: 2000, yo_status: 'success' },
  { id: '5', created_at: '2026-11-28T10:00:00Z', amount: 70000, yo_status: 'failed' },
]);

it('date filters include the selected Uganda day, not the UTC day', () => {
  assert.deepEqual(filterVendorStatement(rows, { ...emptyVendorFilters, from: '2026-12-01', to: '2026-12-01' }).map(r => r.id), ['request:1']);
});
it('item, status and type filters intersect across the whole account', () => {
  assert.deepEqual(filterVendorStatement(rows, { ...emptyVendorFilters, search: ' meat ', status: 'awaiting_finance', type: 'meal_plan' }).map(r => r.id), ['request:2']);
  assert.equal(filterVendorStatement(rows, { ...emptyVendorFilters, search: 'meat', status: 'paid' }).length, 0);
});
it('totals include paid charges, exclude failed payouts and cancelled outstanding amounts', () => {
  assert.deepEqual(vendorStatementTotals(rows), { requested: 80000, approved: 81000, paid: 114000, outstanding: 18000 });
});
it('printed subset totals match the filtered records, not the full account', () => {
  const filtered = filterVendorStatement(rows, { ...emptyVendorFilters, search: 'Fauza' });
  assert.deepEqual(vendorStatementTotals(filtered), { requested: 52000, approved: 52000, paid: 52000, outstanding: 0 });
});
it('payment initiators are not presented as unrecorded approvers', () => {
  const [record] = vendorStatementRecords([], [{ id: 'x', created_at: '2026-11-30T12:00:00Z', initiated_by_name: 'Staff', yo_status: 'cash', amount: 50000 }]);
  assert.equal(record!.initiatedBy, 'Staff');
  assert.equal(record!.adminBy, '');
  assert.equal(record!.financeBy, '');
});