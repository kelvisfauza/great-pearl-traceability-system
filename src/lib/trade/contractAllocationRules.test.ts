import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkAllocation, contractPosition, comparePrice, type ContractTerms, type Allocation } from './contractAllocationRules';

const c: ContractTerms = { id: 'C1', contractedKg: 20_000, quality: 'FAQ', periodStart: '2027-01-01', periodEnd: '2027-03-31', signed: true, weightBasis: 'accepted' };
const c2: ContractTerms = { ...c, id: 'C2', contractedKg: 5_000 };
const req = { itemId: 'R1', itemKg: 10_000, itemQuality: 'FAQ', businessDate: '2027-02-01', contractId: 'C1', kg: 6_000 };

describe('allocation checks', () => {
  it('allows a valid assignment', () => assert.deepEqual(checkAllocation(req, [c], []), { ok: true }));
  it('split leaves remainder; repeat over the item is blocked', () => {
    const a: Allocation[] = [{ itemId: 'R1', contractId: 'C1', kg: 6_000, active: true }];
    assert.deepEqual(checkAllocation({ ...req, contractId: 'C2', kg: 4_000 }, [c, c2], a), { ok: true });
    assert.deepEqual(checkAllocation({ ...req, contractId: 'C2', kg: 4_001 }, [c, c2], a), { ok: false, reason: 'over_item' });
  });
  it('reversed allocations free kilos', () =>
    assert.deepEqual(checkAllocation({ ...req, kg: 10_000 }, [c], [{ itemId: 'R1', contractId: 'C1', kg: 6_000, active: false }]), { ok: true }));
  it('blocks over contract balance', () =>
    assert.deepEqual(checkAllocation({ ...req, contractId: 'C2', kg: 5_001, itemKg: 9_000 }, [c2], []), { ok: false, reason: 'over_contract' }));
  it('blocks expired, accepts after signed extension', () => {
    assert.deepEqual(checkAllocation({ ...req, businessDate: '2027-04-02' }, [c], []), { ok: false, reason: 'outside_period' });
    assert.deepEqual(checkAllocation({ ...req, businessDate: '2027-04-02' }, [{ ...c, periodEnd: '2027-04-30' }], []), { ok: true });
  });
  it('blocks unsigned and wrong quality', () => {
    assert.deepEqual(checkAllocation(req, [{ ...c, signed: false }], []), { ok: false, reason: 'contract_unsigned' });
    assert.deepEqual(checkAllocation({ ...req, itemQuality: 'Screen 18' }, [c], []), { ok: false, reason: 'quality_mismatch' });
  });
  it('spot sale needs a reason', () => {
    assert.deepEqual(checkAllocation({ ...req, contractId: null }, [c], []), { ok: false, reason: 'spot_reason_required' });
    assert.deepEqual(checkAllocation({ ...req, contractId: null, spotReason: 'Walk-in buyer' }, [c], []), { ok: true });
  });
});

describe('contract position', () => {
  it('20,000 contract, 15,000 dispatched, 14,800 accepted: 5,200 outstanding and 200 kg difference', () => {
    const p = contractPosition(c, [], { storeKg: 15_000, dispatchedKg: 15_000, acceptedKg: 14_800 }, '2027-02-01');
    assert.equal(p.creditedKg, 14_800);
    assert.equal(p.outstandingKg, 5_200);
    assert.equal(p.acceptanceDifferenceKg, 200);
    assert.ok(p.flags.includes('quantity_difference'));
  });
  it('allocation alone is not delivery', () => {
    const p = contractPosition(c, [{ itemId: 'R1', contractId: 'C1', kg: 20_000, active: true }], { storeKg: 0, dispatchedKg: 0, acceptedKg: 0 }, '2027-02-01');
    assert.equal(p.reservedKg, 20_000);
    assert.equal(p.outstandingKg, 20_000);
    assert.notEqual(p.status, 'fulfilled');
  });
  it('missing buyer receipt is flagged, not closed', () => {
    const p = contractPosition(c, [], { storeKg: 20_000, dispatchedKg: 20_000, acceptedKg: null }, '2027-04-05');
    assert.equal(p.outstandingKg, null);
    assert.equal(p.status, 'expired_with_balance');
    assert.ok(p.flags.includes('buyer_receipt_missing'));
  });
  it('expiring soon within 14 days', () =>
    assert.equal(contractPosition(c, [], { storeKg: 0, dispatchedKg: 0, acceptedKg: 0 }, '2027-03-20').status, 'expiring_soon'));
});

describe('price comparison', () => {
  const a = { pricePerKg: 12_500, kg: 1_000, grade: 'FAQ', station: 'Kasese', spec: 'MC14' };
  it('signed variance on matching reference', () =>
    assert.deepEqual(comparePrice(a, { pricePerKg: 12_800, grade: 'FAQ', station: 'Kasese', spec: 'MC14' }), { status: 'compared', variancePerKg: -300, varianceTotal: -300_000 }));
  it('missing reference is flagged, not zero', () => assert.deepEqual(comparePrice(a, null), { status: 'no_reference' }));
  it('mismatched station is not comparable', () =>
    assert.deepEqual(comparePrice(a, { pricePerKg: 12_500, grade: 'FAQ', station: 'Bundibugyo', spec: 'MC14' }), { status: 'not_comparable' }));
});
