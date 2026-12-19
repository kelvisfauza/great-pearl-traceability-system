/** Calendar days from the first day to the last, both counted; nothing while either day is unfinished or out of order. */
export function leaveDays(start: string, end: string): number | null {
  const at = (day: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    const t = Date.parse(`${day}T00:00:00Z`);
    return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== day ? null : t;
  };
  const from = at(start);
  const to = at(end);
  return from === null || to === null || to < from ? null : Math.round((to - from) / 86_400_000) + 1;
}

/** Turns typed digits into YYYY-MM-DD as they are entered. */
export function dayText(typed: string): string {
  const digits = typed.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8)].filter(Boolean).join("-");
}
