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
  return (text ?? "").replace(/[,()%*\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

export interface DeliveryTotals {
  deliveries: number;
  kilograms: number;
  bags: number;
}

/** Totals for a day's deliveries. Missing figures count as zero; nothing is estimated. */
export function deliveryTotals(rows: { kilograms: number | string | null; bags: number | string | null }[]): DeliveryTotals {
  return rows.reduce<DeliveryTotals>(
    (sum, row) => ({
      deliveries: sum.deliveries + 1,
      kilograms: sum.kilograms + (Number(row.kilograms) || 0),
      bags: sum.bags + (Number(row.bags) || 0),
    }),
    { deliveries: 0, kilograms: 0, bags: 0 },
  );
}
