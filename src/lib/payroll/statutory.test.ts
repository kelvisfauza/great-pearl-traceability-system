import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePAYE } from './statutory';

const m = 'December 2026';
describe('URA resident PAYE from 1 July 2026', () => {
  it('nil up to 335,000', () => assert.equal(calculatePAYE(335_000, { month: m }), 0));
  it('20% above 335,000', () => assert.equal(calculatePAYE(410_000, { month: m }), 15_000));
  it('25% band to 485,000', () => assert.equal(calculatePAYE(485_000, { month: m }), 33_750));
  it('URA example: 1,000,000 pays 188,250', () => assert.equal(calculatePAYE(1_000_000, { month: m }), 188_250));
  it('extra 10% above 10,000,000', () =>
    assert.equal(calculatePAYE(11_000_000, { month: m }), Math.round(33_750 + 0.3 * (11_000_000 - 485_000) + 100_000)));
  it('July 2026 uses new bands', () => assert.equal(calculatePAYE(300_000, { month: 'July 2026' }), 0));
});

describe('earlier months keep old bands', () => {
  it('June 2026: 300,000 pays 6,500', () => assert.equal(calculatePAYE(300_000, { month: 'June 2026' }), 6_500));
  it('URA example: 1,000,000 paid 202,000', () => assert.equal(calculatePAYE(1_000_000, { month: 'June 2026' }), 202_000));
});

describe('non-resident schedule unchanged', () => {
  it('10% from the first shilling', () => assert.equal(calculatePAYE(300_000, { month: m, nonResident: true }), 30_000));
  it('48,500 at 410,000', () => assert.equal(calculatePAYE(410_000, { month: m, nonResident: true }), 48_500));
});

it('exempt pays nothing', () => assert.equal(calculatePAYE(2_000_000, { exempt: true, month: m }), 0));
