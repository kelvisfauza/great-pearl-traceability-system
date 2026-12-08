import { test } from 'node:test';
import assert from 'node:assert/strict';
import { christmasGiftAmount, christmasGiftDateReached } from './christmasGiftRules';

test('100 percent earns the UGX 200,000 maximum', () => {
  assert.equal(christmasGiftAmount(100), 200000);
  assert.throws(() => christmasGiftAmount(100.01));
});
test('75 percent earns UGX 150,000', () => {
  assert.equal(christmasGiftAmount(75), 150000);
});
test('50 percent earns UGX 100,000', () => {
  assert.equal(christmasGiftAmount(50), 100000);
});
test('missing management score does not invent an award', () => {
  assert.equal(christmasGiftAmount(null), null);
});
test('invalid scores cannot generate awards', () => {
  for (const score of [-1, NaN, Infinity]) assert.throws(() => christmasGiftAmount(score));
  assert.equal(christmasGiftAmount(0), 0);
});
test('gifts start at midnight Uganda time on 18 December 2026', () => {
  assert.equal(christmasGiftDateReached(new Date('2026-12-17T20:59:59.999Z')), false);
  assert.equal(christmasGiftDateReached(new Date('2026-12-17T21:00:00Z')), true);
});