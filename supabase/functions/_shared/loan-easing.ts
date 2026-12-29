// Loan checks eased once risk cover was charged on every loan: a poor guarantor record cuts the offer
// instead of refusing it. Unpaid defaults, a frozen or long-unrecovered overdraft, overdue installments
// and two open loans still refuse.

/** Share of the limit left after loans of this borrower were recovered from a guarantor. */
export const recoveryLimitFactor = (recoveries: number) => (recoveries >= 2 ? 0.3 : recoveries === 1 ? 0.5 : 1);

/** Share of the limit left after loans this borrower guaranteed for others defaulted. */
export const guaranteedDefaultLimitFactor = (defaults: number) => (defaults >= 2 ? 0.4 : defaults === 1 ? 0.6 : 1);

/** What a borrower's own evaluation keeps about a proposed guarantor: who, and whether they can stand. Never their finances. */
export const guarantorForBorrower = (g: { email: string; name: string; capacity: number }) => ({ email: g.email, name: g.name, can_stand: g.capacity > 0 });
