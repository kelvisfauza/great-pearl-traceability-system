// Rules for approving a buying-price request on the phone. They mirror the website's Price Approval panel
// (src/components/admin/PriceApprovalPanel.tsx): change both together.
import { STATION_PRICE_ROWS, type StationPriceValues } from "@/utils/stationPrices";

/** Shown before the approver confirms: approval sets the prices and tells everyone at once. */
export const PRICE_APPROVE_NOTICE =
  "Approving makes these the buying prices straight away, and texts and emails them to all staff and suppliers. This cannot be undone.";

export interface PriceRequestRow extends StationPriceValues {
  status: string | null;
  submitted_by_email: string | null;
  target_date?: string | null;
  is_correction?: boolean | null;
  ice_arabica?: number | null;
  robusta?: number | null;
  exchange_rate?: number | null;
}

const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** What an approver may do with a price request, or null when it is not theirs to decide. */
export function priceReview(row: Pick<PriceRequestRow, "status" | "submitted_by_email">, who: { isAdmin: boolean; email: string }): { canApprove: boolean; note: string | null } | null {
  if (!who.isAdmin || row.status !== "pending") return null;
  // The person who sent the prices never approves them.
  if (same(row.submitted_by_email, who.email)) return { canApprove: false, note: "You cannot approve your own price update request." };
  return { canApprove: true, note: null };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function priceDayWords(day: string | null | undefined): string | null {
  const [year, month, date] = (day ?? "").slice(0, 10).split("-").map(Number);
  if (!year || !month || !date) return null;
  return `${date} ${MONTHS[month - 1] ?? ""} ${year}`;
}

const set = (value: unknown): number | null => {
  const n = Number(value);
  return value === null || value === undefined || !Number.isFinite(n) || n <= 0 ? null : n;
};

/** The lines an approver reads: the day, every station price that was entered, and the market basis. */
export function priceFacts(row: PriceRequestRow): { label: string; value: string }[] {
  const facts: { label: string; value: string }[] = [];
  const day = priceDayWords(row.target_date);
  if (day) facts.push({ label: "Prices for", value: day });
  if (row.is_correction) facts.push({ label: "Correction", value: "Replaces prices already approved today" });
  for (const station of STATION_PRICE_ROWS) {
    const price = set(row[station.key]);
    // A price that was not entered is left out, never shown as zero.
    if (price !== null) facts.push({ label: `${station.location}: ${station.quality}`, value: `UGX ${price.toLocaleString("en-US")} per kg` });
  }
  const ice = set(row.ice_arabica);
  if (ice !== null) facts.push({ label: "ICE Arabica", value: String(ice) });
  const robusta = set(row.robusta);
  if (robusta !== null) facts.push({ label: "Robusta (international)", value: String(robusta) });
  const rate = set(row.exchange_rate);
  if (rate !== null) facts.push({ label: "Exchange rate", value: rate.toLocaleString("en-US") });
  return facts;
}

/** Fields an approval copies into the saved prices; one left empty keeps the price already saved, as on the website. */
export const CARRIED_PRICE_FIELDS = [
  "ice_arabica",
  "robusta",
  "exchange_rate",
  "drugar_local",
  "wugar_local",
  "robusta_faq_local",
  "arabica_outturn",
  "arabica_moisture",
  "arabica_fm",
  "robusta_outturn",
  "robusta_moisture",
  "robusta_fm",
  "sorted_price",
  "parchment_price",
  "parchment_premium",
  "kyarumba_sorted",
  "kyarumba_ordinary",
  "kyarumba_undergrades",
  "rubirizi_drugar_clean",
  "rubirizi_ordinary",
] as const;

type Saved = Record<string, unknown>;

/** The saved reference prices after an approval. */
export function approvedPrices(request: Saved, current: Saved | null, now: string): Saved {
  const next: Saved = {};
  for (const field of CARRIED_PRICE_FIELDS) next[field] = set(request[field]) ?? current?.[field] ?? null;
  // The two Head Office buying prices are always the request's own.
  next["arabica_buying_price"] = request["arabica_buying_price"];
  next["robusta_buying_price"] = request["robusta_buying_price"];
  const params = request["station_params"];
  next["station_params"] = params && typeof params === "object" && Object.keys(params).length > 0 ? params : (current?.["station_params"] ?? {});
  next["last_updated"] = now;
  next["updated_at"] = now;
  return next;
}
