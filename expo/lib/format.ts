/** "UGX 1,250,000" — written out by hand so every phone formats it the same way. */
export function ugx(amount: number): string {
  const whole = Math.round(Math.abs(amount))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${amount < 0 ? "−" : ""}UGX ${whole}`;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** "18 Dec, 20:13" in Uganda time (UTC+3, no daylight saving), whatever the phone's own time zone. */
export function ugandaTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "";
  const local = new Date(time + 3 * 60 * 60 * 1000);
  const minutes = String(local.getUTCMinutes()).padStart(2, "0");
  const hours = String(local.getUTCHours()).padStart(2, "0");
  return `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()] ?? ""}, ${hours}:${minutes}`;
}

/** "18 Dec 2026, 20:13" in Uganda time, for records that can be years old. */
export function ugandaDateTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "";
  const local = new Date(time + 3 * 60 * 60 * 1000);
  const minutes = String(local.getUTCMinutes()).padStart(2, "0");
  const hours = String(local.getUTCHours()).padStart(2, "0");
  return `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()] ?? ""} ${local.getUTCFullYear()}, ${hours}:${minutes}`;
}

/** "1,250.5 kg" — up to one decimal, never a rounded-away half kilogram. */
export function kg(amount: number): string {
  const rounded = Math.round(amount * 10) / 10;
  const [whole = "0", part] = Math.abs(rounded).toString().split(".");
  return `${rounded < 0 ? "−" : ""}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${part ? `.${part}` : ""} kg`;
}

/** "18 Dec 2026" from a saved YYYY-MM-DD day. */
export function dayLabel(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  if (!year || !month || !date) return day;
  return `${date} ${MONTHS[month - 1] ?? ""} ${year}`;
}

/** "18 Dec" from a saved YYYY-MM-DD day, for places where the year is plain. */
export function shortDay(day: string): string {
  const [, month, date] = day.split("-").map(Number);
  if (!month || !date) return day;
  return `${date} ${MONTHS[month - 1] ?? ""}`;
}

const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "December 2026" from a saved YYYY-MM-DD day. */
export function monthLabel(day: string): string {
  const [year, month] = day.split("-").map(Number);
  if (!year || !month) return day;
  return `${FULL_MONTHS[month - 1] ?? ""} ${year}`;
}
