## Phase 2: Trade reports and actionable exceptions

### Sales reports
- Daily, weekly, monthly and yearly views, all in Kampala dates.
- Each view states which date it is based on: sale, dispatch or buyer acceptance. Posting dates are never used.
- Filters: buyer, grade and contract.
- Each view shows kg, sales value and weighted average UGX/kg.

### Price comparisons (kept as two separate sections)
**(a) Buying price**
- Compares the actual supplier buying price with the buying reference that applied on the actual purchase date.
- Grade, station and quality specification must match before any comparison.

**(b) Selling price**
- Compares the sale price with the signed contract price.
- The day's selling reference is shown only when one exists.

**Rules for both**
- Show the signed UGX/kg variance and the total UGX variance on eligible kg.
- A missing or non-comparable reference is flagged and never shown as zero.
- Price and settlement are kept apart: a price variance does not mean anything was paid.

### Trade exception queue
- Every item has an owner, an opened date and a due date.
- Item types:
  - contracts expiring soon
  - unallocated sales
  - missing buyer receipts
  - quantity differences
  - price exceptions
- Each item is resolved with a note, and items are never deleted.

### Role boundaries
- Store and Sales supply the source records.
- Procurement allocates.
- Trade verifies buyer performance and works the exception queue.
- Finance verifies invoices and settlement.
- No department can do another department's step, and every action is written to the audit log.

## Pilot
- One signed contract.
- Dispatch and buyer-receipt evidence sourced independently.
- Run only after the staging tests pass, and only with your sign-off.
- Historical sales remain in Review.
