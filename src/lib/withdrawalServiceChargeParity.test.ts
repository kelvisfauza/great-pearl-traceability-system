// Drift guard: withdrawal service-charge tiers must agree across
// the browser calculator, Admin Wallet Operations' own calculator,
// and the latest SQL withdrawal_service_charge definition in migrations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { withdrawalServiceCharge } from './withdrawalServiceCharge.ts';

const root = join(import.meta.dirname, '..', '..');
type Tier = { op: '<' | '<='; limit: number; fee: number };

function latestSqlTiers(): { file: string; tiers: Tier[]; elseFee: number } {
  const dir = join(root, 'supabase', 'migrations');
  const re = /CREATE OR REPLACE FUNCTION (?:public\.)?withdrawal_service_charge\s*\([\s\S]*?\$function\$([\s\S]*?)\$function\$/gi;
  let found: { file: string; body: string } | null = null;
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    for (const m of readFileSync(join(dir, f), 'utf8').matchAll(re)) found = { file: f, body: m[1] };
  }
  assert.ok(found, 'no withdrawal_service_charge definition in migrations');
  const tiers = [...found.body.matchAll(/WHEN\s+p_amount\s*(<=|<)\s*(\d+)\s+THEN\s+(\d+)/gi)]
    .map((m) => ({ op: m[1] as Tier['op'], limit: +m[2], fee: +m[3] }));
  const elseFee = +(/ELSE\s+(\d+)/i.exec(found.body)?.[1] ?? NaN);
  return { file: found.file, tiers, elseFee };
}

// Admin Wallet Operations' calculator lives in a Deno function that cannot be imported; evaluate its source.
function adminCalculator(): (n: number) => number {
  const src = readFileSync(join(root, 'supabase/functions/admin-wallet-operation/index.ts'), 'utf8');
  const m = /function computeWithdrawFee\(amount: number\): number \{([\s\S]*?)\n\}/.exec(src);
  assert.ok(m, 'computeWithdrawFee not found in admin-wallet-operation');
  const body = m[1].replace(/_/g, '');
  return new Function('amount', body) as (n: number) => number;
}

const sql = latestSqlTiers();
const sqlFee = (a: number) => {
  for (const t of sql.tiers) if (t.op === '<' ? a < t.limit : a <= t.limit) return t.fee;
  return sql.elseFee;
};
const probes = [0, 499, 500, 501, 59_999, 60_000, 60_001, 499_999, 500_000, 500_001, 999_999, 1_000_000, 1_000_001, 5_000_000];

test('latest SQL definition has the expected tier cutoffs', () => {
  assert.deepEqual(sql.tiers, [
    { op: '<', limit: 500, fee: 0 },
    { op: '<=', limit: 60_000, fee: 1_600 },
    { op: '<=', limit: 500_000, fee: 2_200 },
    { op: '<=', limit: 1_000_000, fee: 2_500 },
  ]);
  assert.equal(sql.elseFee, 2_900);
});

test('browser withdrawalServiceCharge matches SQL at every cutoff', () => {
  for (const a of probes) assert.equal(withdrawalServiceCharge(a), sqlFee(a), `amount ${a}`);
});

test('Admin Wallet Operations computeWithdrawFee matches SQL at every cutoff', () => {
  const admin = adminCalculator();
  for (const a of probes) assert.equal(admin(a), sqlFee(a), `amount ${a}`);
});
