export const dailyWorkFields = [
  { id: 'work_completed', label: 'Work completed today' },
  { id: 'work_outcomes', label: 'Results and reconciliation references' },
  { id: 'work_blockers', label: 'Blockers or support needed (write None if none)' },
  { id: 'work_next_steps', label: 'Next working day priorities' },
] as const;

export const kampalaReportDate = (now = new Date()) =>
  new Date(now.getTime() + 3 * 3600000).toISOString().slice(0, 10);

export const missingDailyWorkFields = (data: Record<string, unknown>) =>
  dailyWorkFields.filter(({ id }) => typeof data[id] !== 'string' || !String(data[id]).trim() || String(data[id]).length > 4000);