// The rules for recording Milling work from the phone, following the website's Milling forms (new hulling
// record, payment received, new customer) so both give a customer the same charge and the same balance.

export const DEFAULT_RATE = 150;
/** Under 20 kg the website charges a flat UGX 3,000. */
const SMALL_LOT_KG = 20;
const SMALL_LOT_CHARGE = 3000;
export const PAYMENT_METHODS = ["Cash", "Mobile Money", "Bank Transfer"] as const;

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;

export function hullingCharge(kilograms: number, ratePerKg: number): number {
  return kilograms < SMALL_LOT_KG ? SMALL_LOT_CHARGE : Math.round(kilograms * ratePerKg);
}

export interface HullingEntry {
  kilograms: number;
  ratePerKg: number;
  amountPaid: number;
}

/** Why a hulling record cannot be saved, or nothing when it can. `owed` is what the customer owes before it. */
export function hullingProblem(entry: HullingEntry, owed: number): string | null {
  if (!(entry.kilograms > 0)) return "Enter the kilograms hulled.";
  if (entry.kilograms > 100_000) return "Check the kilograms: that is more than one hulling record can hold.";
  if (!(entry.ratePerKg > 0)) return "Enter the rate per kilogram.";
  if (entry.amountPaid < 0) return "The amount paid cannot be less than zero.";
  const most = hullingCharge(entry.kilograms, entry.ratePerKg) + Math.max(0, owed);
  if (entry.amountPaid > most)
    return `The amount paid is more than this charge and what the customer already owes (${money(most)}).`;
  return null;
}

/** Why a payment cannot be saved, or nothing when it can. */
export function paymentProblem(amount: number, owed: number): string | null {
  if (!(amount > 0)) return "Enter the amount paid.";
  if (!(owed > 0)) return "This customer does not owe anything.";
  if (amount > owed) return `The customer owes ${money(owed)}. Enter that or less.`;
  return null;
}

/** The website's local 0XXXXXXXXX form, so the USSD lookup finds the customer; empty means no number. */
export function localPhone(typed: string | null | undefined): string | null {
  const digits = (typed ?? "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("256")) return `0${digits.slice(3)}`;
  if (digits.startsWith("0")) return digits;
  if (digits.length === 9) return `0${digits}`;
  return digits;
}

export function customerProblem(entry: { name: string; phone: string | null; openingBalance: number }): string | null {
  if (!entry.name.trim()) return "Enter the customer's full name.";
  if (entry.phone && !/^0\d{9}$/.test(entry.phone)) return "Enter a 10-digit phone number, or leave it empty.";
  if (entry.openingBalance < 0) return "The opening balance cannot be less than zero.";
  return null;
}
