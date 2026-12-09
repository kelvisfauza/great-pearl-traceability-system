# Store-to-Sales contract allocation and Trade oversight — phased plan

## Ground rules
- Planning only: no merge, publish, migration, backfill, live record change or production test.
- No separate staging backend exists. This draft and the main project share the one live database, so nothing can be tested here. Testing needs a staging copy of the database seeded only with synthetic records. Until one exists, every test below stays unrun.
- This draft also cannot change the database structure. That work is done from the main project once you approve, and only after staging exists.
- Scope covers only Store, Sales, Procurement and Trade.

## What exists today (checked read-only, 9 Dec)
- Buyer contracts: 29 contracts, each with an allocated-quantity total and a delivery period. None is running today (all delivery periods have ended).
- Contract allocations link a contract to a sale with kg. There are 79 of them, all sale-based, with no release link, status or correction history.
- Store releases: 72 numbered clearance forms. Each holds batch lines, an optional sale link, a contract link and a Procurement status. 12 are waiting for Procurement.
- Sales: 246 sales records, with date, customer, type, weight, unit price and receipt file. 177 have no contract allocation and no linked release.
- Dispatch forms: these record Store weight, buyer weight and the weight difference. 95 of them include a buyer weight.
- Batch-to-sale deductions, buying prices (market_prices, price_history) and saved assessments already exist and are reused.
