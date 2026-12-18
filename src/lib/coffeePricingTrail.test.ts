import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marketPricingTrail, qualityPricingTrail } from './coffeePricingTrail';
import { calculateQualityPrice, defaultCalculatorInputs } from './qualityPriceCalculator';

test('ICE multiplication shows the exact product, rounding and UGX 500 margin', () => {
  const trail = marketPricingTrail(4147, 3.18, 500);
  assert.equal(trail.steps[0]!.value, 13187.460000000001);
  assert.equal(trail.steps[1]!.value, 13187);
  assert.equal(trail.finalPrice, 12687);
  assert.equal(marketPricingTrail(360, 45, 500).finalPrice, 15700);
});

test('saved calculations keep their recorded margin and prices', () => {
  const trail = marketPricingTrail(360, 45, 800, { market: 16000, buying: 15200 });
  assert.equal(trail.steps[1]!.value, 16000);
  assert.equal(trail.steps[2]!.value, 800);
  assert.equal(trail.finalPrice, 15200);
});

test('Robusta trail deducts only excess moisture, G1 and G2', () => {
  const trail = qualityPricingTrail({ ...defaultCalculatorInputs, refPrice: '10900', moisture: '15', gp1: '4', gp2: '12' }, 'robusta');
  assert.equal(trail.steps.find(step => step.label === 'Moisture deduction')?.change, -109);
  assert.equal(trail.steps.find(step => step.label === 'Group 1 deduction')?.change, -109);
  assert.equal(trail.steps.find(step => step.label === 'Group 2 deduction')?.change, -436);
  assert.equal(trail.finalPrice, 10246);
});

test('Arabica trail uses 2% moisture, 50 G1, 20 G2 and distinct Less-12 factors', () => {
  const inputs = { ...defaultCalculatorInputs, refPrice: '15000', moisture: '15', gp1: '5', gp2: '11', less12: '2', pods: '1' };
  const final = qualityPricingTrail(inputs, 'arabica');
  const outturn = qualityPricingTrail(inputs, 'arabica', 'outturn');
  assert.equal(final.steps.find(step => step.label === 'Moisture deduction')?.change, -300);
  assert.equal(final.steps.find(step => step.label === 'Group 1 deduction')?.change, -50);
  assert.equal(final.steps.find(step => step.label === 'Group 2 deduction')?.change, -20);
  assert.equal(final.steps.find(step => step.label === 'Less-12 deduction')?.change, -40);
  assert.equal(outturn.steps.find(step => step.label === 'Less-12 deduction')?.change, -30);
  assert.equal(final.steps.find(step => step.label === 'Pods deduction')?.change, -100);
});

for (const coffeeType of ['arabica', 'robusta']) {
  test(`${coffeeType} trail reconciles to the existing calculator across premium, penalty, discretion and rejection cases`, () => {
    const cases = [
      { moisture: '13', gp1: '0', gp2: '0' },
      { moisture: '18', gp1: '14', gp2: '28', less12: '4', pods: '4', husks: '4', stones: '4' },
      { moisture: '15', gp1: '4', gp2: '12', less12: '1', pods: '1', husks: '1', stones: '1', discretion: '500' },
      { moisture: '14', discretion: '-500' },
      { moisture: '18.1' },
    ];
    for (const values of cases) {
      const inputs = { ...defaultCalculatorInputs, refPrice: '15000', ...values };
      const result = calculateQualityPrice(inputs, coffeeType);
      const trail = qualityPricingTrail(inputs, coffeeType);
      if (result.finalPrice === null) assert.equal(trail.finalPrice, null);
      else assert.ok(Math.abs((trail.finalPrice ?? 0) - result.finalPrice) < 0.00001);
      assert.equal(Boolean(trail.rejection), result.rejectFinal);
      if (coffeeType === 'arabica') assert.equal(qualityPricingTrail(inputs, coffeeType, 'outturn').finalPrice, result.outturnPrice);
    }
  });
}

test('no reference price never produces a payable price', () => {
  assert.equal(qualityPricingTrail(defaultCalculatorInputs, 'arabica').finalPrice, null);
  assert.equal(qualityPricingTrail(defaultCalculatorInputs, 'robusta').finalPrice, null);
});