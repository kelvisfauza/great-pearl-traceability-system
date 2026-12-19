// Rules for the phone Store screen, shared with its server operation.

const STAGES: Record<string, string> = {
  pending: "Waiting for Quality",
  quality_review: "With Quality",
  assessed: "Assessed",
  awaiting_pricing: "Awaiting pricing",
  quality_rejected: "Rejected by Quality",
  inventory: "In stock",
  sold_out: "Sold",
};

/** Where a delivery stands, in the words Store staff use. An unknown status is shown as saved, never guessed. */
export function deliveryStage(status: string | null | undefined): string {
  const key = (status ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  if (!key) return "Not set";
  return STAGES[key] ?? (status ?? "").trim();
}

/** Search text made safe for a filter: the characters that would change the filter's meaning are dropped. */
export function deliverySearchTerm(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/[,()%*\\"]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

export interface DeliveryTotals {
  deliveries: number;
  kilograms: number;
  bags: number;
}

/** Totals for a day's deliveries. Missing figures count as zero; nothing is estimated. */
export function deliveryTotals(
  rows: { kilograms: number | string | null; bags: number | string | null }[],
): DeliveryTotals {
  return rows.reduce<DeliveryTotals>(
    (sum, row) => ({
      deliveries: sum.deliveries + 1,
      kilograms: sum.kilograms + (Number(row.kilograms) || 0),
      bags: sum.bags + (Number(row.bags) || 0),
    }),
    { deliveries: 0, kilograms: 0, bags: 0 },
  );
}

// ---- Recording a delivery ----

/** Today's date in Uganda (UTC+3, no daylight saving) as YYYY-MM-DD. */
export function kampalaDay(now: Date = new Date()): string {
  return new Date(now.getTime() + 3 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

/** Why a delivery day cannot be used, or null when it can: a real calendar day, not after today. */
export function deliveryDayProblem(day: string, today: string): string | null {
  const real =
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    !Number.isNaN(Date.parse(`${day}T00:00:00Z`));
  if (!real || new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) !== day)
    return "Choose a valid delivery day.";
  if (day > today) return "The delivery day cannot be after today.";
  return null;
}

/** Batch numbers are the delivery day (YYYYMMDD) followed by that day's running number. */
export function batchBelongsToDay(batch: string, day: string): boolean {
  return /^\d{11,14}$/.test(batch) && batch.startsWith(day.replace(/-/g, ""));
}

/** A supplier name made safe for an exact, case-blind match: the pattern characters are escaped. */
export function exactNamePattern(name: string): string {
  return name.trim().replace(/[\\%_]/g, "\\$&");
}
