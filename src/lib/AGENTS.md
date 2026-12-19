# src/lib

- Keep the Arabica and Robusta assessment price formulas in assessmentPricing.ts, called by the website calculators and the phone assessment save, so one delivery cannot be priced two ways.
- Keep the Procurement follow-up rules in procurementActions.ts, called by the website Action Center and the phone Procurement read, and feed them every saved delivery (paged), so a supplier with an old delivery is never listed as never having delivered.
