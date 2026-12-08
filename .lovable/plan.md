# GRN QR cash posting: findings and fix plan (read-only so far)

## Findings (from the current code and read-only production queries)
The deployed QR handler, `handlePay` in `src/pages/GRNScanPay.tsx` (lines ~432-510), runs six separate browser writes. It never checks the result of the last three.
1. It updates `finance_coffee_lots` to set **only** `finance_status='PAID'` and notes. It never sets `payment_status`, `amount_paid_ugx` or `balance_ugx`, so lots end up PAID / UNPAID / 0 paid / full balance due. This step also runs **before** the payment row is inserted.
2. It inserts `supplier_payments` without `status`, `payment_date` or `reference`. The column default `'POSTED'` supplies the CASH/POSTED status, and no settlement date or voucher is captured.
3. It reads `finance_cash_balance` and then writes `current_balance = before - amount` as a separate step. The result is unchecked and can be lost if two scans run at the same time.
4. It inserts `finance_cash_transactions` with the columns `description`, `reference_number`, `performed_by` and `balance_before`. **None of these exist** in the live table (actual columns: reference, notes, created_by, balance_after, status, …). So every cashbook write fails, and the error is ignored.
5. It inserts `audit_logs` with valid columns, but production has **0** `SUPPLIER_PAYMENT_QR` rows since 7 Dec. The insert is therefore being rejected, most likely by row-level security for this role, and the error is ignored. This still needs confirming.
6. It writes no `grn_payment_allocations` or partial-payment records.

Production check: **14** CASH `supplier_payments` rows since 7 Dec link to lots with finance_status PAID and amount_paid_ugx 0. This matches your 4 + 10. There are no `supplier_payments` or `finance_coffee_lots` triggers to repair the fields afterwards.

This confirms your earlier hypothesis and adds two points: the cashbook failure is a column mismatch (deterministic), not an intermittent error. And the cash balance step (3) **may have succeeded**, so `finance_cash_balance` may have been reduced by up to the 14 amounts with no matching cashbook lines. Verifying this is the first step of the reconciliation.

Comparison: the standard path (`supabase/functions/finance-partial-payment`) runs on the server. It updates `amount_paid_ugx` and `payment_status` (PARTIALLY_PAID/FULLY_PAID) and finalizes only when the balance reaches zero. The QR path bypasses it entirely.

## Proposed fix
One server routine, `post_grn_cash_settlement(p_lot_id, p_expected_amount, p_settlement_date, p_voucher_ref, p_idempotency_key, p_notes)`, as a security-definer RPC with a public wrapper. In a single transaction it:
- checks that the caller is active Finance (`can_process_finance()`), and checks that the expected amount and the lot's identity match the saved lot (keeps the existing GRN binding checks)
- row-locks the lot and the cash balance (`FOR UPDATE`)
- is idempotent: a unique `(idempotency_key)` and a unique open posting per lot mean a repeat or concurrent scan returns the existing posting and writes nothing new
- refuses a lot that is already settled (amount_paid ≥ total or payment_status FULLY_PAID) with `ALREADY_SETTLED`, so it never posts twice
- in one transaction inserts `supplier_payments` (CASH, POSTED, payment_date = settlement date, reference = voucher), updates the lot (finance_status PAID, payment_status FULLY_PAID, amount_paid_ugx, balance_ugx 0), inserts the `finance_cash_transactions` outbound line with the real columns (reference = voucher, created_by, balance_after), updates `finance_cash_balance`, inserts the `grn_payment_allocations` row and inserts `audit_logs`. Any failure rolls everything back.
- only records a settlement. It never calls GosentePay, Yo or any payout, so cash paid offline before entry can be recorded safely.
- has a backdated-settlement option: settlement date and voucher are required in the QR dialog, and the date may be earlier than today, but not in the future.

Client: `handlePay` calls this one RPC, shows the returned saved posting, and prints only from what was read back. All direct table writes are removed. The existing button lock stays only as a convenience.

## Tests (staging, synthetic records only)
- Success: one lot leads to exactly one payment, the lot shows FULLY_PAID with paid = total and balance 0, one cashbook line, one audit row, and the cash balance drops once, by exactly the amount.
- Failed journal write (forced, e.g. a test trigger raising on the cashbook insert): no payment, lot unchanged, balance unchanged, no audit row.
- Repeated scan with the same key returns the same posting. Two concurrent sessions (parallel clients) produce one posting and one `ALREADY_SETTLED`/duplicate result.
- Already-settled receipt is refused with no writes. A partially paid lot posts only the remaining balance, or is refused, depending on the owner's rule.
- Unauthorized role and an amount mismatch are refused.
- Plus a small unit test for the client mapping of the RPC response.

## Historical reconciliation (separate, read-only)
A read-only report, with no fixes, that lists each QR cash payment since the QR page went live:
- the payment row, the lot fields, any matching cashbook line, allocation and audit row, and the classification (e.g. "status-only mismatch", "missing cashbook")
- a comparison of `finance_cash_balance` against the sum of cashbook lines, to see whether step 3 reduced the balance without a journal line
- a CSV for Finance to confirm, per row, whether cash was actually handed over, with the real date and voucher

Corrections happen only later, through the new routine in a "record historical settlement" mode, one row at a time after Finance confirms. Nothing is automatic, and nothing pays out or re-posts.

## Open decision
Should a partially paid lot scanned by QR post only its remaining balance, or be refused and sent to the standard part-payment screen?
