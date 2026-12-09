## Synthetic staging tests (staging only, all synthetic records)
1. Release first, then the sale links: the sale takes over the allocation and kg is not counted twice.
2. Sale first, then a release links: the release takes over the allocation, and a reconcile is required when both sides carry allocations.
3. Repeated and concurrent allocation of the same item: only one succeeds and the other is refused.
4. Split across two contracts: the remainder is shown and over-allocation is blocked.
5. Spot sale: a reason is required and no contract is affected.
6. Contract expiry: blocked after the end date, then allowed after a signed extension that another person approves.
7. Accepted-weight discrepancy: the 20,000 / 15,000 / 14,800 example gives 5,200 outstanding and a separate 200 kg flag.
8. Price references: a mismatched grade or station, or a missing reference, produces a flag and never a zero variance. A posting date later than the business date does not change which reference applies.
9. Unauthorized role attempts are refused, and corrections leave a reversal plus a new entry in the audit trail.

## Technical details
- Reuse these existing tables: buyer_contracts, contract_allocations, store_clearance_forms, sales_transactions, dispatch_monitoring_forms, inventory_batch_sales, market_prices, price_history and audit_logs.
- New fields:
  - buyer_contracts: weight_basis, signed status
  - contract_allocations: allocation item id, status (active or reversed), reversal link, reason, business date
- New tables:
  - an allocation item table with exactly one release, one sale, or both
  - contract_extensions, holding the signed document, approver and new terms
  - trade_exceptions, with owner, due date and resolution
- All allocation writes go through one private, permission-checked routine that row-locks the item and the contract. Duplicates, over-quantity, ineligible or expired contracts and period checks are enforced in that routine. Allocations are idempotent per request key.
- Triggers on release, sale and link changes create or merge queue items. They never allocate.
- Reports run on read-only views using Kampala dates. Price comparisons need a match on grade, station and specification, and return a "no reference" status instead of zero.
- Permissions:
  - Procurement: allocate
  - Procurement leads and Admin: correct
  - a second Admin: approve extensions
  - Trade: read and resolve exceptions
  - Finance: read settlement
- Order of work: build staging, then apply the schema from the main project, then run the tests, then the pilot.
