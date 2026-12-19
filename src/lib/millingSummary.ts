// The Milling month figures, shared by the phone read so it follows the website's Milling page (useMillingData):
// this month's hulling, what was charged, what came in as cash, what is still unpaid and the month's expenses.
import { kampalaDay } from "./storeDeliveries";

/** The first day of the Kampala month holding `now`, and of the month after, as YYYY-MM-DD. */
export function kampalaMonth(now: Date): { start: string; next: string } {
  const [year = 0, month = 1] = kampalaDay(now).split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return { start: `${year}-${pad(month)}-01`, next: `${nextYear}-${pad(nextMonth)}-01` };
}

const sum = <T>(rows: T[], value: (row: T) => number | null) => rows.reduce((total, row) => total + (Number(value(row)) || 0), 0);

export function millingMonth(
  hulling: { kgs_hulled: number | null; total_amount: number | null; amount_paid: number | null; balance: number | null }[],
  payments: { amount_paid: number | null }[],
  expenses: { amount: number | null }[],
) {
  const charged = sum(hulling, (row) => row.total_amount);
  const spent = sum(expenses, (row) => row.amount);
  return {
    jobs: hulling.length,
    kilograms: sum(hulling, (row) => row.kgs_hulled),
    charged,
    // Paid at hulling plus payments recorded later in the month, as the website's "Cash Received".
    cashReceived: sum(hulling, (row) => row.amount_paid) + sum(payments, (row) => row.amount_paid),
    unpaid: sum(hulling, (row) => row.balance),
    expenses: spent,
    net: charged - spent,
  };
}

/** Customers counted as the website does (status exactly "Active"), with what all of them owe now. */
export function millingCustomers(rows: { status: string | null; current_balance: number | null }[]) {
  return {
    total: rows.length,
    active: rows.filter((row) => row.status === "Active").length,
    owing: rows.filter((row) => (Number(row.current_balance) || 0) > 0).length,
    owed: sum(rows, (row) => Math.max(0, Number(row.current_balance) || 0)),
  };
}
