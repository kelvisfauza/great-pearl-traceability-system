// The rules for recording a sale from the phone. They follow the website's Coffee Sales Form: a saved
// customer, a coffee type in stock, kilograms within what is in stock, a price, the truck and the driver;
// the same sale saved twice is refused. Saving a sale takes the coffee off store stock in the database.
export const SALE_PRICE_PER_KG_MAX = 1_000_000;
export const SALE_TEXT_MAX = 120;

export interface SaleEntry {
  // The sale day, YYYY-MM-DD.
  date: string;
  coffeeType: string;
  kg: number;
  unitPrice: number;
  moisture?: number | undefined;
  truck: string;
  driver: string;
}

export interface SaleContext {
  today: string;
  yesterday: string;
  customerActive: boolean;
  // Kilograms in stock for the coffee type; null when the type has no stock at all.
  availableKg: number | null;
  // Whether a sale to this customer of this coffee and weight is already saved for that day.
  duplicate: boolean;
}

const plain = (kg: number) => (Math.round(kg * 10) / 10).toLocaleString("en-US");

/** The sale's total in whole shillings. */
export const saleTotal = (kg: number, unitPrice: number) => Math.round(kg * unitPrice);

/** Why the sale cannot be saved, or null. */
export function saleProblem(entry: SaleEntry, context: SaleContext): string | null {
  const real = /^\d{4}-\d{2}-\d{2}$/.test(entry.date) && !Number.isNaN(Date.parse(`${entry.date}T00:00:00Z`)) && new Date(`${entry.date}T00:00:00Z`).toISOString().slice(0, 10) === entry.date;
  if (!real) return "Choose a valid sale day.";
  if (entry.date > context.today) return "The sale day cannot be after today.";
  if (!context.customerActive) return "Choose a customer from the list.";
  if (context.availableKg === null) return `There is no ${entry.coffeeType} in stock to sell.`;
  if (!Number.isFinite(entry.kg) || entry.kg <= 0) return "Enter the kilograms sold.";
  if (entry.kg > context.availableKg) return `Only ${plain(context.availableKg)} kg of ${entry.coffeeType} is in stock. You cannot sell ${plain(entry.kg)} kg.`;
  if (!Number.isInteger(entry.unitPrice) || entry.unitPrice <= 0) return "Enter the price per kilogram in whole shillings.";
  if (entry.unitPrice > SALE_PRICE_PER_KG_MAX) return "That price per kilogram is too high. Check the figure.";
  if (entry.moisture !== undefined && (!Number.isFinite(entry.moisture) || entry.moisture <= 0 || entry.moisture > 100)) return "Enter the moisture as a percentage, or leave it empty.";
  if (!entry.truck.trim()) return "Enter the truck's number plate.";
  if (!entry.driver.trim()) return "Enter the driver's name.";
  if (context.duplicate) return "This sale is already saved: the same customer, coffee and kilograms on that day. Check the sales list.";
  return null;
}
