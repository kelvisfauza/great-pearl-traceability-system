// Rules for the phone Inventory screen. They follow the website's Inventory page: stock is the coffee left in
// batches that are not sold out, split into Robusta and Arabica by the batch's coffee type.

export interface StockBatch {
  status: string | null;
  coffee_type: string | null;
  total_kilograms: number | string | null;
  remaining_kilograms: number | string | null;
}

const kilograms = (value: number | string | null) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
};

export const isSoldOut = (batch: Pick<StockBatch, "status">) => batch.status === "sold_out";
export const isRobustaBatch = (type: string | null | undefined) => (type ?? "").toLowerCase().includes("robusta");
export const isArabicaBatch = (type: string | null | undefined) => (type ?? "").toLowerCase().includes("arabica");

export interface StockSummary {
  activeBatches: number;
  soldOutBatches: number;
  // Kilograms left in batches that are not sold out.
  availableKg: number;
  robustaKg: number;
  arabicaKg: number;
  // Kilograms left as a share of what those batches received, 0 to 100.
  remainingPercent: number;
}

/** The website's stock overview figures. */
export function stockSummary(batches: StockBatch[]): StockSummary {
  const active = batches.filter((batch) => !isSoldOut(batch));
  const left = (list: StockBatch[]) => list.reduce((sum, batch) => sum + kilograms(batch.remaining_kilograms), 0);
  const availableKg = left(active);
  const received = active.reduce((sum, batch) => sum + kilograms(batch.total_kilograms), 0);
  return {
    activeBatches: active.length,
    soldOutBatches: batches.length - active.length,
    availableKg,
    robustaKg: left(active.filter((batch) => isRobustaBatch(batch.coffee_type))),
    arabicaKg: left(active.filter((batch) => isArabicaBatch(batch.coffee_type))),
    remainingPercent: received > 0 ? (availableKg / received) * 100 : 0,
  };
}

/** Where a batch stands, in plain words. */
export function batchStatusLabel(status: string | null | undefined): string {
  const saved = (status ?? "").trim().toLowerCase();
  if (saved === "sold_out") return "Sold out";
  if (saved === "selling") return "Selling";
  return "In stock";
}
