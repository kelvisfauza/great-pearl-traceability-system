// What Store staff type into the delivery form, read the way they type it.

/** "1,240.5", "1240.5 kg" or "1 240" as kilograms above zero; null when it is not such a figure. */
export function parseKilograms(text: string): number | null {
  const typed = text.replace(/kgs?\.?$/i, "").replace(/\s+/g, "");
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(typed)) return null;
  const amount = Number(typed.replace(/,/g, ""));
  return Number.isFinite(amount) && amount > 0 && amount <= 1_000_000 ? amount : null;
}

/** A whole number of bags above zero; null for anything else, half bags included. */
export function parseBags(text: string): number | null {
  const typed = text.replace(/bags?$/i, "").replace(/[\s,]+/g, "");
  if (!/^\d+$/.test(typed)) return null;
  const count = Number(typed);
  return count > 0 && count <= 100_000 ? count : null;
}

/** The Uganda calendar day (UTC+3) as YYYY-MM-DD, `daysAgo` days before today. */
export function ugandaDay(daysAgo = 0, now: Date = new Date()): string {
  return new Date(now.getTime() + 3 * 60 * 60 * 1000 - daysAgo * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** A moisture reading between 0 and 100, with or without a % sign; null for anything else. */
export function parseMoisture(text: string): number | null {
  const typed = text.replace(/%$/, "").replace(/\s+/g, "");
  if (!/^\d+(\.\d+)?$/.test(typed)) return null;
  const reading = Number(typed);
  return reading >= 0 && reading <= 100 ? reading : null;
}
