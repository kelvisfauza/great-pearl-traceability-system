// The figures on the phone Dashboard, worked out from saved Store deliveries. They follow the website
// dashboard's cards (today against yesterday, the last seven days, this month against last month), counted
// by the Uganda calendar day so a delivery never lands on the wrong day.
import { ugandaDay } from "./priceRequest";

export interface DeliveryRow {
  kilograms: number | string | null;
  bags: number | string | null;
  batch_number: string | null;
  // The delivery day, YYYY-MM-DD.
  date: string | null;
  // When the delivery was entered.
  created_at: string | null;
}

/** Days shown in the recent list, today included. */
export const RECENT_DAYS = 7;

const UGANDA_OFFSET_MS = 3 * 60 * 60 * 1000;
const number = (value: unknown) => Number(value) || 0;

/** The first instant of the Uganda month `addMonths` away from the one `now` falls in. */
export function ugandaMonthStart(now: Date, addMonths = 0): Date {
  const local = new Date(now.getTime() + UGANDA_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + addMonths, 1) - UGANDA_OFFSET_MS);
}

/** The whole-number change from `previous` to `current`, or null when there is nothing to compare against. */
export function changePercent(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

const total = (rows: DeliveryRow[]) => ({
  kg: rows.reduce((sum, row) => sum + number(row.kilograms), 0),
  bags: rows.reduce((sum, row) => sum + number(row.bags), 0),
  deliveries: rows.length,
});

const month = (rows: DeliveryRow[]) => ({
  ...total(rows),
  batches: new Set(rows.map((row) => row.batch_number).filter(Boolean)).size,
});

/** `recent` holds deliveries dated in the last seven days; `entered` those entered since last month began. */
export function dashboardFigures(recent: DeliveryRow[], entered: DeliveryRow[], now: Date) {
  const on = (day: string) => recent.filter((row) => row.date === day);
  const days = Array.from({ length: RECENT_DAYS }, (_, i) => ugandaDay(now, -i));
  const today = total(on(days[0] ?? ""));
  const yesterday = total(on(days[1] ?? ""));
  const thisStart = ugandaMonthStart(now).getTime();
  const lastStart = ugandaMonthStart(now, -1).getTime();
  const at = (row: DeliveryRow) => (row.created_at ? new Date(row.created_at).getTime() : Number.NaN);
  const thisMonth = month(entered.filter((row) => at(row) >= thisStart));
  const lastMonth = month(entered.filter((row) => at(row) >= lastStart && at(row) < thisStart));
  return {
    today,
    yesterday,
    changeOnYesterday: changePercent(today.kg, yesterday.kg),
    days: days.map((day) => ({ day, ...total(on(day)) })),
    thisMonth,
    lastMonth,
    changeOnLastMonth: changePercent(thisMonth.kg, lastMonth.kg),
  };
}
