// What Procurement staff type into the daily report's figures, read the way they type it.

/** A whole number from zero up, with or without thousands commas; empty counts as zero, anything else is null. */
export function parseCount(text: string): number | null {
  const typed = text.replace(/[\s,]+/g, "");
  if (typed === "") return 0;
  if (!/^\d+$/.test(typed)) return null;
  const count = Number(typed);
  return count <= 100_000 ? count : null;
}

/** Kilograms or a price from zero up ("1,240.5", "14 800", "UGX 14,800"); empty counts as zero. */
export function parseAmount(text: string, most: number): number | null {
  const typed = text.replace(/^ugx/i, "").replace(/kgs?\.?$/i, "").replace(/\s+/g, "");
  if (typed === "") return 0;
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(typed)) return null;
  const amount = Number(typed.replace(/,/g, ""));
  return Number.isFinite(amount) && amount <= most ? amount : null;
}
