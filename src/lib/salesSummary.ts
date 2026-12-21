// The phone Sales & Marketing figures and the customer checks. They follow the website page: the month's
// sales are the saved sales dated in that calendar month, and a customer needs a name, a country and an email.
export interface SaleRow {
  // The sale day, YYYY-MM-DD.
  date: string;
  weight: number | string | null;
  total_amount: number | string | null;
}

const number = (value: unknown) => Number(value) || 0;

const totals = (rows: SaleRow[]) => ({
  kg: rows.reduce((sum, row) => sum + number(row.weight), 0),
  value: rows.reduce((sum, row) => sum + number(row.total_amount), 0),
  sales: rows.length,
});

/** The month before a YYYY-MM month. */
export function monthBefore(month: string): string {
  const [year = 0, m = 1] = month.split("-").map(Number);
  const before = new Date(Date.UTC(year, m - 2, 1));
  return before.toISOString().slice(0, 7);
}

/** This month's and last month's sales, by the sale day; `today` is the Uganda day, YYYY-MM-DD. */
export function salesMonths(rows: SaleRow[], today: string) {
  const month = today.slice(0, 7);
  const before = monthBefore(month);
  return {
    thisMonth: totals(rows.filter((row) => row.date.slice(0, 7) === month)),
    lastMonth: totals(rows.filter((row) => row.date.slice(0, 7) === before)),
  };
}

export interface CustomerEntry {
  name: string;
  country: string;
  email: string;
  phone?: string | undefined;
}

export const CUSTOMER_NAME_MAX = 120;

/** Why a new customer cannot be saved, or null. */
export function customerProblem(entry: CustomerEntry, existingNames: string[]): string | null {
  const name = entry.name.trim();
  if (!name) return "Enter the customer's name.";
  if (name.length > CUSTOMER_NAME_MAX) return "The customer's name is too long.";
  if (!entry.country.trim()) return "Enter the customer's country.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry.email.trim())) return "Enter the customer's email address.";
  const phone = (entry.phone ?? "").trim();
  if (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) return "Enter the phone number in digits, or leave it empty.";
  const same = (a: string) => a.trim().replace(/\s+/g, " ").toLowerCase();
  if (existingNames.some((existing) => same(existing) === same(name))) return `${name} is already a customer.`;
  return null;
}
