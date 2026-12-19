// What Quality staff type into the assessment form, read the way they type it.
import { parseMoisture } from "./delivery-form";

/** "14,000", "14000" or "UGX 14 000" as a price per kilogram above zero; null when it is not such a figure. */
export function parsePrice(text: string): number | null {
  const typed = text.replace(/^ugx/i, "").replace(/\s+/g, "");
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(typed)) return null;
  const amount = Number(typed.replace(/,/g, ""));
  return Number.isFinite(amount) && amount > 0 && amount <= 1_000_000 ? amount : null;
}

/** A percentage reading: undefined when left empty, null when it is not a figure between 0 and 100. */
export function parseReading(text: string): number | null | undefined {
  return text.trim() === "" ? undefined : parseMoisture(text.trim());
}

/** "500", "500 g" or "1,200" as grams above zero; null when it is not such a figure. */
export function parseGrams(text: string): number | null {
  const typed = text.replace(/(g|grams?)\.?$/i, "").replace(/\s+/g, "");
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(typed)) return null;
  const amount = Number(typed.replace(/,/g, ""));
  return Number.isFinite(amount) && amount > 0 && amount <= 100_000 ? amount : null;
}
