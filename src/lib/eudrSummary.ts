// The figures and labels behind the EUDR screens, shared by the phone's EUDR operations. They follow the
// website's EUDR Documentation page: documented and available come from the documents, sold from the sales.

const LABELS: Record<string, string> = {
  documented: "Documented",
  available: "Available",
  partially_sold: "Partly sold",
  sold_out: "Sold out",
};

/** The saved status in plain words; an unknown status is shown as saved. */
export function eudrStatusLabel(status: string | null | undefined): string {
  const key = (status ?? "").trim().toLowerCase();
  return LABELS[key] ?? (status?.trim() || "Not recorded");
}

export interface EudrTotals {
  documents: number;
  documentedKg: number;
  availableKg: number;
  /** Nothing when the person may not see EUDR sales, so an unreadable list never reads as "none sold". */
  soldKg: number | null;
}

const amount = (value: unknown) => Number(value) || 0;

export function eudrTotals(
  documents: readonly { total_kilograms: unknown; available_kilograms: unknown }[],
  sales: readonly { kilograms: unknown }[] | null,
): EudrTotals {
  return {
    documents: documents.length,
    documentedKg: documents.reduce((sum, row) => sum + amount(row.total_kilograms), 0),
    availableKg: documents.reduce((sum, row) => sum + amount(row.available_kilograms), 0),
    soldKg: sales ? sales.reduce((sum, row) => sum + amount(row.kilograms), 0) : null,
  };
}
