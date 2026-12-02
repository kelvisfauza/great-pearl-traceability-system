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
export interface TimelineEvent { at: string; kind: string; page: string | null; detail: string | null }

const PAGE_NAMES: Record<string, string> = {
  '/': 'Dashboard', '/milling': 'Milling', '/store': 'Store', '/quality-control': 'Quality Control', '/procurement': 'Procurement',
  '/finance': 'Finance', '/sales': 'Sales', '/approvals': 'Approvals', '/quick-loans': 'Loans', '/vault': 'Vault', '/hr': 'Human Resources',
  '/it': 'IT', '/work-tasks': 'Work Tasks', '/reports': 'Reports', '/admin/treasury': 'Treasury', '/settings': 'Settings', '/inventory': 'Inventory',
  '/field-operations': 'Field Operations', '/logistics': 'Logistics', '/eudr-documentation': 'EUDR', '/user-daily-reports': 'Daily Reports',
};
const RECORD_NAMES: Record<string, string> = {
  coffee_records: 'coffee delivery', quality_assessments: 'quality assessment', sales_transactions: 'sale', milling_transactions: 'milling transaction',
  milling_jobs: 'milling job', milling_cash_transactions: 'milling payment', milling_expenses: 'milling expense', finance_expenses: 'expense',
  approval_requests: 'request', employee_daily_reports: 'daily report', remote_work_tasks: 'work task', field_purchases: 'field purchase',
  market_prices: 'price', supplier_payments: 'supplier payment', suppliers: 'supplier', eudr_dispatch_reports: 'EUDR dispatch',
  quality_dispatch_analyses: 'dispatch analysis', store_clearances: 'clearance note', pending_supplier_requests: 'supplier proposal',
  provider_submission_requests: 'provider request',
};
const VERB: Record<string, string> = { insert: 'added', update: 'updated', delete: 'deleted' };

export const pageName = (path: string | null) => {
  if (!path) return 'a page';
  const p = path.split('?')[0];
  if (PAGE_NAMES[p]) return PAGE_NAMES[p];
  const base = '/' + (p.split('/')[1] || '');
  return PAGE_NAMES[base] || p.replace(/^\//, '').replace(/[-_/]/g, ' ');
};
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Africa/Kampala', hour: '2-digit', minute: '2-digit' });
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Turns raw events into readable lines: "10:02 opened Milling — 4 clicks; added 3 milling transactions". */
export function timelineLines(events: TimelineEvent[]): string[] {
  const lines: string[] = [];
  let cur: { at: string; page: string; clicks: number; typing: number; saved: Map<string, number> } | null = null;
  const flush = () => {
    if (!cur) return;
    const bits: string[] = [];
    if (cur.clicks) bits.push(plural(cur.clicks, 'click'));
    if (cur.typing) bits.push(`typed in ${plural(cur.typing, 'form')}`);
    for (const [k, n] of cur.saved) { const [v, t] = k.split('|'); bits.push(`${v} ${plural(n, t)}`); }
    lines.push(`${time(cur.at)} opened ${cur.page}${bits.length ? ' — ' + bits.join('; ') : ''}`);
    cur = null;
  };
  for (const e of events) {
    if (e.kind === 'sign_in') { flush(); lines.push(`${time(e.at)} signed in`); continue; }
    if (e.kind === 'saved') {
      const key = `${VERB[e.detail || ''] || 'changed'}|${RECORD_NAMES[e.page || ''] || (e.page || 'record').replace(/_/g, ' ')}`;
      if (!cur) cur = { at: e.at, page: 'the system', clicks: 0, typing: 0, saved: new Map() };
      cur.saved.set(key, (cur.saved.get(key) || 0) + 1); continue;
    }
    const page = pageName(e.page);
    if (!cur || (e.kind === 'page_visit' && cur.page !== page) || (cur.page !== page && cur.page !== 'the system')) { flush(); cur = { at: e.at, page, clicks: 0, typing: 0, saved: new Map() }; }
    if (cur.page === 'the system') cur.page = page;
    if (e.kind === 'interaction') cur.clicks++;
    else if (e.kind === 'data_entry') cur.typing++;
  }
  flush();
  return lines;
}
