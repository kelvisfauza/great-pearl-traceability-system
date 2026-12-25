// Rules for the administrators' loan tracker. Pure: no network or database, shared by the server and its tests.

/** Today's date in Uganda, as YYYY-MM-DD: an installment is overdue once that day has passed. */
export function ugandaToday(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Africa/Kampala" });
}

export interface OpenInstallment {
  dueDate: string;
  amountDue: number;
  amountPaid: number;
  status: string;
}

/** What is still to pay on an installment. */
export const installmentOwed = (row: Pick<OpenInstallment, "amountDue" | "amountPaid">) => Math.max(0, Math.round(row.amountDue - row.amountPaid));

/** An installment still waiting for money. Paid, cancelled and waived ones are closed. */
export const installmentOpen = (row: OpenInstallment) => ["pending", "overdue"].includes(row.status.toLowerCase()) && installmentOwed(row) > 0;

/** Overdue means the due day is before today in Uganda; an installment due today is not late yet. */
export const installmentOverdue = (row: OpenInstallment, today: string) => installmentOpen(row) && row.dueDate < today;

/** The next thing a borrower has to pay: the earliest open installment, with how many are already late. */
export function nextRepayment(rows: OpenInstallment[], today: string): { dueDate: string | null; amount: number; overdue: number; overdueAmount: number } {
  const open = rows.filter(installmentOpen).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const late = open.filter((row) => installmentOverdue(row, today));
  const first = open[0];
  return { dueDate: first?.dueDate ?? null, amount: first ? installmentOwed(first) : 0, overdue: late.length, overdueAmount: late.reduce((sum, row) => sum + installmentOwed(row), 0) };
}

/** The date seven days after today, for "due this week". */
export function daysAhead(today: string, days: number): string {
  const at = new Date(`${today}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

/**
 * A Uganda mobile number as the collection service takes it (2567XXXXXXXX), from the ways people write one.
 * Null when it is not a mobile number, so no prompt is sent to a number that cannot receive it.
 */
export function ugandaMobile(phone: string | null | undefined): string | null {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `256${digits.slice(1)}`;
  else if (digits.length === 9 && digits.startsWith("7")) digits = `256${digits}`;
  return /^2567\d{8}$/.test(digits) ? digits : null;
}

/** Why an amount cannot be asked for against a loan; null when it can. The database checks the same before money moves. */
export function repaymentAmountProblem(amount: number, payoff: number): string | null {
  if (payoff <= 0) return "Nothing is owed on this loan.";
  if (!Number.isFinite(amount) || amount <= 0 || amount !== Math.floor(amount)) return "Enter the amount in whole shillings.";
  if (amount > payoff) return `The most that can be paid on this loan now is UGX ${payoff.toLocaleString("en-US")}.`;
  if (amount < 500 && amount < payoff) return "Minimum amount is UGX 500.";
  return null;
}

/** A collection prompt sent in the last ten minutes is still on the person's phone: a second one could take the money twice. */
export const COLLECTION_WAIT_MS = 10 * 60_000;
