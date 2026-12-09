## Phase 1: one Procurement allocation queue

### Entering the queue
- When Store saves a release, it enters "Needs allocation" at its full net kg.
- When Sales saves a sale that is not linked to a release, that sale enters the same queue.
- If one side is later linked to the other, the two merge into a single queue item:
  - Release first, then sale: the sale takes over the release's existing allocations.
  - Sale first, then release: the release takes over the sale's allocations.
  - If both sides already have allocations, Procurement must reconcile them before the item can close. The kilos are counted once, on the shared item.
- Historical sales with no link (currently 177) go to a separate "Review" list. They are never allocated automatically.

### What Procurement can do
- Assign the kilos to one running contract, or split them across several, or mark a genuine spot sale with a stated reason.
- Allocate only part of an item. The remaining kg stays visible and the item stays open.
- The system blocks:
  - assigning the same kilos twice
  - assigning more kg than the item has
  - more kg than the contract has left unreserved
  - a contract whose quality or grade does not match
  - a contract that has expired or is not yet signed
  - an allocation outside the contract's delivery period, unless a signed extension covers that date
- Corrections are made by reversing an allocation and creating a new one, with a reason and the person's name. Nothing is deleted. Only Procurement leads and Admin can make corrections.
- Extensions require an uploaded signed document, a new end date or quantity, and approval by someone other than the requester.
- Every original link stays in place: receipt, batch, release, sale, dispatch and buyer receipt.
- Dates stay separate. The business dates (release, dispatch, buyer acceptance, sale) are entered as they happened, and the posting time is recorded on its own. Late entry is allowed, and no step requires the software to be used before the real purchase, analysis, pricing or payment.

### How Trade follows each contract
For each contract, these figures are kept separate:

| Figure | Source |
|---|---|
| Contracted kg | The signed contract, plus any signed extensions |
| Reserved kg | Active allocations |
| Dispatched kg | Linked dispatch forms |
| Buyer-accepted kg | Buyer receipt or buyer weight, with evidence attached |
| Credited kg | Dispatched or accepted kg, according to the contract's weight basis |
| Outstanding kg | Contracted minus credited |

- An allocation never counts as a completed delivery.
- Each contract has a weight basis (store, dispatch or buyer-accepted), set from the signed contract. If the basis is not recorded, the contract is flagged.
- Status:
  - Running
  - Expiring within 14 days
  - Fulfilled: credited kg is at least the contracted kg and all evidence is present
  - Expired with balance
  - Changes and extensions history
- Missing evidence raises a flag. It never closes a contract.
- Synthetic check: a 20,000 kg contract on accepted-weight basis, with 15,000 kg dispatched and 14,800 kg accepted, shows 14,800 credited and 5,200 outstanding. The 200 kg difference is shown as a separate discrepancy.
