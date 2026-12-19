// How a staff member's own loans read on the phone. Viewing only: the loan records themselves are unchanged.

const LABELS: Record<string, string> = {
  pending_guarantor: "Waiting for guarantor",
  guarantor_declined: "Guarantor declined",
  pending_admin: "Waiting for Admin",
  counter_offered: "Counter-offer to answer",
  revision_pending_signature: "Revised terms to sign",
  active: "Active",
  completed: "Repaid",
  paid_off: "Repaid",
  topped_up: "Replaced by a top-up",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const KINDS: Record<string, string> = {
  quick: "Quick loan",
  long_term: "Long-term loan",
  business: "Business loan",
  pure_salary: "Salary loan",
  monthly: "Loan",
};

export const loanStateLabel = (state: string) => LABELS[state] ?? state.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
export const loanKindLabel = (kind: string | null, topUp: boolean) => `${KINDS[kind ?? ""] ?? "Loan"}${topUp ? " (top-up)" : ""}`;
/** Money is still owed only on an active loan. */
export const loanIsOpen = (state: string) => state === "active";

export interface InstallmentRow {
  due_date: string;
  amount_due: number | null;
  amount_paid: number | null;
  status: string | null;
}

const unpaid = (row: InstallmentRow) => row.status !== "paid" && (Number(row.amount_due) || 0) > (Number(row.amount_paid) || 0);

/** The earliest installment still owed and how many are past their day (today in Uganda as YYYY-MM-DD). */
export function installmentSummary(rows: InstallmentRow[], today: string): { nextDue: { due: string; amount: number } | null; overdue: number } {
  const owed = rows.filter(unpaid).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const first = owed[0];
  return {
    nextDue: first ? { due: first.due_date, amount: (Number(first.amount_due) || 0) - (Number(first.amount_paid) || 0) } : null,
    overdue: owed.filter((row) => row.due_date < today).length,
  };
}
