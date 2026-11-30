import type { QualityCalculatorInputs } from './qualityPriceCalculator';
import { coffeeRejectionReason } from './coffeeRejectionRules';

export interface PricingStep {
  label: string;
  formula: string;
  value: number;
  unit: '%' | 'UGX/kg';
  change?: number;
  balance?: number;
}

export interface PricingTrail {
  steps: PricingStep[];
  finalPrice: number | null;
  rejection: string | null;
}

export const pricingNumber = (value: number) => Number.isFinite(value)
  ? value.toLocaleString('en-UG', { maximumFractionDigits: 4 }) : '—';

// Presentation only: never used to approve, save or replace an authoritative price.
export function qualityPricingTrail(inputs: QualityCalculatorInputs, coffeeType: string, mode: 'final' | 'outturn' = 'final'): PricingTrail {
  const n = (key: keyof QualityCalculatorInputs) => {
    const value = Number.parseFloat(inputs[key]);
    return Number.isFinite(value) ? value : 0;
  };
  const ref = n('refPrice'), m = n('moisture'), g1 = n('gp1'), g2 = n('gp2');
  const l = n('less12'), p = n('pods'), h = n('husks'), s = n('stones');
  const r = n('robustaInArabica'), d = n('discretion');
  const arabica = coffeeType.toLowerCase().includes('arabica');
  const over = (value: number, threshold: number) => Math.max(0, value - threshold);
  const f = pricingNumber;
  const steps: PricingStep[] = [];
  let balance = ref;
  const derived = (label: string, formula: string, value: number) => steps.push({ label, formula, value, unit: '%' });
  const cash = (label: string, formula: string, change: number) => {
    balance += change;
    steps.push({ label, formula, value: Math.abs(change), unit: 'UGX/kg', change, balance });
  };
  steps.push({ label: 'Reference price', formula: `${f(ref)} UGX/kg`, value: ref, unit: 'UGX/kg', balance });
  const rejection = coffeeRejectionReason({ moisture: m, gp1: g1, gp2: g2, less12: l, pods: p, husks: h, stones: s, robustaInArabica: r }, arabica);
  derived('Foreign matter', `${f(p)} + ${f(h)} + ${f(s)}`, p + h + s);
  if (!arabica) {
    derived('Outturn', `100 − (${f(g1)} + ${f(g2)} + ${f(l)} + ${f(p + h + s)})`, 100 - g1 - g2 - l - p - h - s);
    const parts = [
      ['Moisture', m, 14], ['Group 1', g1, 3], ['Group 2', g2, 8],
    ] as const;
    for (const [label, reading, threshold] of parts) {
      const excess = over(reading, threshold);
      cash(`${label} deduction`, `max(0, ${f(reading)} − ${threshold}) × ${f(ref)} × 0.01 = ${f(excess)} × ${f(ref)} × 0.01`, -excess * ref / 100);
    }
    for (const [label, reading] of [['Less-12', l], ['Pods', p], ['Husks', h], ['Stones', s]] as const) {
      cash(`${label} deduction`, `${f(reading)} × ${f(ref)} × 0.01`, -reading * ref / 100);
    }
    cash('Discretion deduction (signed)', `${f(d)} UGX/kg deducted`, -d);
    if (balance < 0) cash('Minimum price adjustment', `max(0, ${f(balance)})`, -balance);
  } else {
    const em = over(m, 14), eg1 = over(g1, 4), eg2 = over(g2, 10), el = over(l, 1);
    const clean = 100 - em - eg1 - eg2 - el - r;
    derived('Actual outturn', `100 − (${[g1, g2, p, h, s, l, r].map(f).join(' + ')})`, 100 - g1 - g2 - p - h - s - l - r);
    derived('Clean D14', `100 − (${[em, eg1, eg2, el, r].map(f).join(' + ')})`, clean);
    derived('Adjusted outturn', `100 − (${[em, eg1, eg2, p, h, s, el, r].map(f).join(' + ')})`, clean - p - h - s);
    const high = over(clean, 82) * 50;
    const premium = g1 <= 1 && g2 <= 5 && m <= 13 && clean >= 80 && l <= 1 && r === 0
      && (mode === 'outturn' || (p === 0 && h === 0 && s === 0));
    cash('Capped premium block', `min(${premium ? '2,000' : '0'} + ${f(high)}, 2,000); premium ${premium ? 'eligible' : 'not eligible'}`, Math.min((premium ? 2000 : 0) + high, 2000));
    cash('Moisture deduction', `max(0, ${f(m)} − 14) × ${f(ref)} × 0.02 = ${f(em)} × ${f(ref)} × 0.02`, -em * ref * 0.02);
    cash('Group 1 deduction', `max(0, ${f(g1)} − 4) × 50`, -eg1 * 50);
    cash('Group 2 deduction', `max(0, ${f(g2)} − 10) × 20`, -eg2 * 20);
    cash('Low D14 deduction', `max(0, 78 − ${f(clean)}) × 50`, -over(78, clean) * 50);
    cash('High D14 bonus', `max(0, ${f(clean)} − 82) × 50`, high);
    if (mode === 'final') {
      for (const [label, reading, factor] of [['Pods', p, 100], ['Husks', h, 150], ['Stones', s, 150]] as const) {
        cash(`${label} deduction`, `${f(reading)} × ${factor}`, -reading * factor);
      }
    }
    const factor = mode === 'final' ? 40 : 30;
    cash('Less-12 deduction', `max(0, ${f(l)} − 1) × ${factor}`, -el * factor);
    cash('Robusta contamination deduction', `${f(r)} × 100`, -r * 100);
    cash('Discretion adjustment (signed)', `${f(d)} UGX/kg added`, d);
  }
  return { steps, finalPrice: ref > 0 && !rejection ? balance : null, rejection };
}

export function marketPricingTrail(ice: number, multiplier: number, margin: number, saved?: { market: number; buying: number }): PricingTrail {
  const raw = ice * multiplier;
  const market = saved?.market ?? Math.round(raw);
  const buying = saved?.buying ?? market - margin;
  return {
    rejection: null,
    finalPrice: buying,
    steps: [
      { label: 'ICE × multiplying factor', formula: `${pricingNumber(ice)} × ${pricingNumber(multiplier)}`, value: raw, unit: 'UGX/kg' },
      { label: saved ? 'Recorded market price' : 'Rounded market price', formula: `round(${pricingNumber(raw)})${saved && market !== Math.round(raw) ? '; saved value retained' : ''}`, value: market, unit: 'UGX/kg', balance: market },
      { label: saved ? 'Recorded margin' : 'Buying margin', formula: `${pricingNumber(market)} − ${pricingNumber(margin)}`, value: margin, unit: 'UGX/kg', change: -margin, balance: buying },
    ],
  };
}