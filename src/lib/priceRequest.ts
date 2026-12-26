// The rules for sending the day's buying prices for approval, shared by the phone's save and its tests.
// They follow the website's price form (ReferencePriceInput): change both together.
import { STATION_PRICE_ROWS } from "@/utils/stationPrices";

/** From 7 PM Uganda time the prices being set are tomorrow's. */
export const NEXT_DAY_FROM_HOUR = 19;
/** No coffee is bought above this per kilogram; a larger figure is a typing slip. */
export const PRICE_PER_KG_MAX = 100_000;

export const UGANDA_OFFSET_MS = 3 * 60 * 60 * 1000;

export function ugandaDay(now: Date, addDays = 0): string {
  const local = new Date(now.getTime() + UGANDA_OFFSET_MS);
  local.setUTCDate(local.getUTCDate() + addDays);
  return local.toISOString().slice(0, 10);
}

/** The day the prices are for: today until 7 PM in Uganda, tomorrow after. */
export function priceTargetDay(now: Date): { day: string; nextDay: boolean } {
  const hour = new Date(now.getTime() + UGANDA_OFFSET_MS).getUTCHours();
  const nextDay = hour >= NEXT_DAY_FROM_HOUR;
  return { day: ugandaDay(now, nextDay ? 1 : 0), nextDay };
}

export type PriceEntry = {
  prices: Record<string, number>;
  params: Record<string, { moisture?: number | undefined; outturn?: number | undefined; fm?: number | undefined }>;
  iceArabica: number;
  robusta: number;
  exchangeRate: number;
};

const KEYS = new Set<string>(STATION_PRICE_ROWS.map((row) => row.key));
const nameOf = (key: string) => {
  const row = STATION_PRICE_ROWS.find((r) => r.key === key);
  return row ? `${row.location} ${row.quality}` : key;
};

/** Why these prices cannot be sent, or null. */
export function priceRequestProblem(entry: PriceEntry): string | null {
  const typed = Object.entries(entry.prices);
  for (const [key, price] of typed) {
    if (!KEYS.has(key)) return "One of the prices is not on the price list. Update the app and try again.";
    if (!Number.isFinite(price) || price < 0) return `Type the ${nameOf(key)} price as a figure.`;
    if (price > PRICE_PER_KG_MAX) return `The ${nameOf(key)} price is above UGX ${PRICE_PER_KG_MAX.toLocaleString("en-US")} per kg. Check the figure.`;
  }
  if (!typed.some(([, price]) => price > 0)) return "Enter at least one buying price.";
  for (const [key, basis] of Object.entries(entry.params)) {
    if (!KEYS.has(key)) return "One of the quality figures is not on the price list. Update the app and try again.";
    for (const value of [basis.moisture, basis.outturn, basis.fm]) {
      if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 100)) return `The ${nameOf(key)} quality figures are percentages between 0 and 100.`;
    }
  }
  for (const [label, value] of [["ICE Arabica", entry.iceArabica], ["Robusta", entry.robusta], ["exchange rate", entry.exchangeRate]] as const) {
    if (!Number.isFinite(value) || value < 0) return `Type the ${label} figure as a number.`;
  }
  return null;
}
