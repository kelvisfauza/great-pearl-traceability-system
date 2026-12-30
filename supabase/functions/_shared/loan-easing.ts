// Loan checks eased once risk cover was charged on every loan: a poor guarantor record cuts the offer
// instead of refusing it. Unpaid defaults, a frozen or long-unrecovered overdraft, overdue installments
// and two open loans still refuse.

/** Share of the limit left after loans of this borrower were recovered from a guarantor. */
export const recoveryLimitFactor = (recoveries: number) => (recoveries >= 2 ? 0.3 : recoveries === 1 ? 0.5 : 1);

/** Share of the limit left after loans this borrower guaranteed for others defaulted. */
export const guaranteedDefaultLimitFactor = (defaults: number) => (defaults >= 2 ? 0.4 : defaults === 1 ? 0.6 : 1);

/** What a borrower's own evaluation keeps about a proposed guarantor: who, and whether they can stand. Never their finances. */
export const guarantorForBorrower = (g: { email: string; name: string; capacity: number }) => ({ email: g.email, name: g.name, can_stand: g.capacity > 0 });

export type OverdraftRow = { status: string | null; outstanding_balance: number | string | null; frozen: boolean | null; first_negative_at: string | null };

/** One overdraft picture from every account a borrower has. A closed account that owes nothing is history, not risk. */
export function overdraftPosture(rows: OverdraftRow[], now = Date.now()) {
  const live = rows.filter((r) => r.status !== "closed" || Number(r.outstanding_balance || 0) > 0);
  const owing = live.filter((r) => Number(r.outstanding_balance || 0) > 0 && r.first_negative_at);
  const earliest = owing.length ? Math.min(...owing.map((r) => new Date(r.first_negative_at as string).getTime())) : null;
  return {
    active: live.some((r) => r.status === "active"),
    outstanding: live.reduce((s, r) => s + Number(r.outstanding_balance || 0), 0),
    frozen: live.some((r) => r.frozen === true),
    staleDays: earliest === null ? 0 : Math.max(0, Math.floor((now - earliest) / 86400000)),
  };
}
