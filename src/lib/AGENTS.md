# src/lib

- Keep the Arabica and Robusta assessment price formulas in assessmentPricing.ts, called by the website calculators and the phone assessment save, so one delivery cannot be priced two ways.
- Keep the Procurement follow-up rules in procurementActions.ts, called by the website Action Center and the phone Procurement read, and feed them every saved delivery (paged), so a supplier with an old delivery is never listed as never having delivered.
- Keep new-loan pricing and request checks in loanRequest.ts and the terms wording in loanTerms.ts (with its version); the phone's loan request uses them, and a change to the website's request form in QuickLoans must be made in both so one loan is never priced two ways.
- Keep the phone's loan approval rules in loanApproval.ts (amount to the wallet, installments, who may decide); they mirror the approval in QuickLoans, so a change to either is made in both, and the website's own save is still separate writes while the phone uses approve_loan_and_disburse.
- Keep the phone's description of each plain System Settings control in settingsControls.ts (saved record, defaults, limits); it mirrors the website control in src/components/admin, so a change to a website control's fields, defaults or saved record is made in both.
