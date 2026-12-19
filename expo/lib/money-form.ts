// What staff type into the phone's money and milling forms, read the way they type it. The server works out
// and checks every figure again; these only shape the form.

/** Whole shillings from "30,000", "30 000" or "UGX 30000"; null for anything else, zero included. */
export function parseShillings(text: string): number | null {
  const typed = text.replace(/^\s*ugx/i, "").replace(/[\s,]+/g, "");
  if (!/^\d{1,10}$/.test(typed)) return null;
  const amount = Number(typed);
  return amount > 0 ? amount : null;
}

/** Whole shillings where nothing typed means zero (an amount paid now, an opening balance). */
export function parseShillingsOrZero(text: string): number | null {
  return text.trim() === "" ? 0 : /^[\s0,]+$/.test(text) ? 0 : parseShillings(text);
}

/** Kilograms such as "500", "1,240.5" or "62 kg"; null for anything else, zero included. */
export function parseKilograms(text: string): number | null {
  const typed = text.replace(/kgs?\.?\s*$/i, "").replace(/[\s,]+/g, "");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(typed)) return null;
  const kilograms = Number(typed);
  return kilograms > 0 ? kilograms : null;
}

/** The Milling charge as the website works it out: a flat UGX 3,000 under 20 kg, otherwise kilograms × rate. */
export function hullingCharge(kilograms: number, ratePerKg: number): number {
  return kilograms < 20 ? 3000 : Math.round(kilograms * ratePerKg);
}
