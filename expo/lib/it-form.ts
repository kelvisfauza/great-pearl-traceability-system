/** What to send for a permission change: only what was switched on or off since the account was opened. */
export function permissionDiff(saved: readonly string[], chosen: readonly string[]): { add: string[]; remove: string[] } {
  return { add: chosen.filter((permission) => !saved.includes(permission)), remove: saved.filter((permission) => !chosen.includes(permission)) };
}

/** "Just now", "12 min ago", "3 h ago" or "2 days ago" for a saved moment. */
export function sinceText(iso: string | null, now: number = Date.now()): string {
  const time = iso ? new Date(iso).getTime() : Number.NaN;
  if (Number.isNaN(time)) return "Never";
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

/** "1 h 5 min" for a session's length. */
export function minutesText(minutes: number | null): string {
  if (minutes === null) return "";
  if (minutes < 1) return "Under a minute";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  return `${Math.floor(minutes / 60)} h ${Math.round(minutes % 60)} min`;
}

/** The day before or after a saved YYYY-MM-DD day. */
export function shiftDay(day: string, by: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
}
