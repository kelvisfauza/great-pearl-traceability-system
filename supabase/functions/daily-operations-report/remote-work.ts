export interface RemoteWorker {
  id: string; name: string; department: string | null;
  on_leave: boolean; suspended: boolean; sign_ins: number; first_sign_in: string | null;
  actions: { type: string; count: number }[];
  reports: { submitted_at: string; data: Record<string, unknown> }[];
}

export function remoteWorkerSummary(worker: RemoteWorker) {
  const status = worker.on_leave ? 'Approved leave — report not required'
    : worker.suspended ? 'Suspended — report not required'
    : worker.reports.length ? `Submitted (${worker.reports.length})` : 'Daily report missing';
  const activity = worker.actions.map(a => `${a.type.replace(/_/g, ' ')}: ${a.count}`).join('; ') || 'No recorded actions';
  const work = worker.reports.map(r => Object.entries(r.data)
    .filter(([key, value]) => !['supported_departments', 'report_number', 'is_monthly_report'].includes(key) && value !== null && value !== '')
    .map(([key, value]) => `${key.replace(/_/g, ' ')}: ${Array.isArray(value) ? value.join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value)}`)
    .join('\n')).join('\n\n') || 'No written work report';
  const login = worker.first_sign_in ? new Date(worker.first_sign_in).toLocaleTimeString('en-GB', { timeZone: 'Africa/Kampala' }) : 'Not recorded';
  return { status, activity, work, login };
}