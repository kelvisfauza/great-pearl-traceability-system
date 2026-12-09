# Uganda PAYE 2026 update — assessment

## Findings (read-only)
- Payroll tax is worked out in two matching copies: the app's payroll preview rules and the server payroll preview. Both still use the old resident bands (nil to 235,000; 10% to 335,000; 10,000+20% to 410,000; 25,000+30% above; extra 10% above 10m).
- There is no resident/non-resident setting per employee, only "PAYE exempt". Everyone is taxed on the resident schedule.
- There is no effective-date handling: one band table is used for every month.
- Saved payroll (July–November 2026, 75 payments, about UGX 599,000 PAYE in total) was worked out on the old bands. Under the new bands, anyone earning a taxable 235,001–335,000 should pay nil, and every taxpayer above that pays less (e.g. 1,000,000 taxable: 202,000 old vs 188,250 new).
- Saved payslips are stored figures, so changing the rules will not change history.

## Proposed change (needs approval)
1. Add dated band tables: old resident bands before 1 Jul 2026, new resident bands from 1 Jul 2026, and the unchanged non-resident schedule.
2. Pick the table by the payroll month, so a recalculated preview for an old month gives old figures.
3. Add an optional "non-resident" marker on employee tax profiles (default resident); non-residents get no tax-free threshold.
4. Keep both copies identical; small tests for each band edge (335,000; 335,001; 410,000; 485,000; 10,000,000) taken from URA's figures, including the 1,000,000 → 188,250 example.
5. No change to saved payroll, payments, wallets or treasury.

## Separate, later decision
- July–November 2026 PAYE was over-deducted. A read-only list of each payment, PAYE charged vs PAYE due under the new bands, and the difference, for Finance to review. Any refund or URA adjustment only on your explicit instruction.

## Technical details
- Files: src/lib/payroll/statutory.ts and supabase/functions/_shared/statutory.ts (calculatePAYE), used by run-payroll-preview.
- Signature becomes calculatePAYE(taxable, { exempt, resident, month }).
- Tests in vitest beside statutory.ts; no database tests.
