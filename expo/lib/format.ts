/** "UGX 1,250,000" — written out by hand so every phone formats it the same way. */
export function ugx(amount: number): string {
  const whole = Math.round(Math.abs(amount)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${amount < 0 ? "−" : ""}UGX ${whole}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "18 Dec, 20:13" in Uganda time (UTC+3, no daylight saving), whatever the phone's own time zone. */
export function ugandaTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "";
  const local = new Date(time + 3 * 60 * 60 * 1000);
  const minutes = String(local.getUTCMinutes()).padStart(2, "0");
  const hours = String(local.getUTCHours()).padStart(2, "0");
  return `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()] ?? ""}, ${hours}:${minutes}`;
}
