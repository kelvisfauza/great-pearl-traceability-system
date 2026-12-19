// The Payment Tracker's wording and sums, shared by the phone read so both follow the website page
// (src/pages/PaymentTracker.tsx): what a payment is, how far it has been paid and what each stage says.

const SOURCE_LABELS: Record<string, string> = {
  provider: "Meal plan / provider",
  withdrawal: "Staff withdrawal",
  supplier: "Supplier coffee",
  expense: "Expense request",
  wallet_op: "Wallet payment",
};

export const sourceLabel = (source: string): string => SOURCE_LABELS[source] ?? source.replace(/_/g, " ");

export type TrackerState = "part_paid" | "fully_paid" | "balance_rejected" | "other";

export const trackerState = (status: string): TrackerState =>
  status === "part_paid" || status === "fully_paid" || status === "balance_rejected" ? status : "other";

export function stateLabel(state: TrackerState): string {
  if (state === "fully_paid") return "Fully paid";
  if (state === "balance_rejected") return "Balance rejected";
  return "Part paid";
}

/** The website's name for a payment stage: the first that clears the balance is "Paid in full". */
export function stageLabel(index: number, balanceAfter: number): string {
  if (balanceAfter <= 0) return index === 0 ? "Paid in full" : "Balance paid";
  return `Part payment ${index + 1}`;
}

/** How much of the total is paid, 0 to 100; a payment with no total counts as nothing paid. */
export function paidPercent(total: number, paid: number): number {
  if (!(total > 0)) return 0;
  return Math.max(0, Math.min(100, (paid / total) * 100));
}

/** What is still owed across payments that are part paid; rejected balances are not owed. */
export const outstandingBalance = (rows: { status: string; balance: number | null }[]): number =>
  rows.filter((row) => row.status === "part_paid").reduce((sum, row) => sum + (Number(row.balance) || 0), 0);
