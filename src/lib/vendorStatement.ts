export interface VendorStatementRecord {
  id: string;
  source: 'request' | 'payment';
  date: string;
  reference: string;
  type: string;
  description: string;
  status: string;
  requested: number;
  approved: number;
  paid: number;
  outstanding: number;
  procurementBy: string;
  procurementDate: string;
  procurementDecision: string;
  adminBy: string;
  financeBy: string;
  initiatedBy: string;
  method: string;
  paymentStatus: string;
  paymentReference: string;
  notes: string;
  rejection: string;
}

export const emptyVendorFilters = { search: '', from: '', to: '', status: 'all', type: 'all' };
export type VendorStatementFilters = typeof emptyVendorFilters;
const amount = (value: unknown) => Number(value || 0);

export function vendorStatementRecords(requests: any[], payments: any[]): VendorStatementRecord[] {
  const rows: VendorStatementRecord[] = requests.map(r => {
    const status = String(r.status || '').toLowerCase();
    const approved = amount(r.approved_amount), paid = amount(r.paid_amount);
    return {
      id: `request:${r.id}`, source: 'request', date: r.created_at,
      reference: r.paper_document_number || r.invoice_number || r.id,
      type: r.request_type || 'service_provider', description: r.description || '', status,
      requested: amount(r.requested_amount), approved, paid,
      outstanding: ['rejected', 'cancelled', 'failed'].includes(status) ? 0 : Math.max(approved - paid, 0),
      procurementBy: r.procurement_reviewed_by || '', procurementDate: r.procurement_reviewed_at || '',
      procurementDecision: r.procurement_decision || '', adminBy: r.admin_approved_by_name || r.reviewed_by_name || '',
      financeBy: r.finance_released_by_name || '', initiatedBy: '', method: r.requested_payment_method || '',
      paymentStatus: r.payout_status || '', paymentReference: '', notes: r.procurement_notes || '', rejection: r.rejection_reason || '',
    };
  });
  for (const p of payments) {
    const status = String(p.yo_status || '').toLowerCase();
    const paid = ['paid', 'success', 'cash'].includes(status) ? amount(p.amount) + amount(p.withdraw_charge) : 0;
    rows.push({
      id: `payment:${p.id}`, source: 'payment', date: p.created_at,
      reference: p.yo_reference || p.id, type: 'other_payment', description: p.service_description || '', status,
      requested: 0, approved: 0, paid, outstanding: 0,
      procurementBy: '', procurementDate: '', procurementDecision: '', adminBy: '', financeBy: '',
      initiatedBy: p.initiated_by_name || '', method: p.payment_method || '', paymentStatus: status,
      paymentReference: p.yo_reference || '', notes: p.notes || '', rejection: '',
    });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

export function vendorCalendarDate(date: string): string {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(parsed);
  const get = (type: string) => parts.find(p => p.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function filterVendorStatement(rows: VendorStatementRecord[], filters: VendorStatementFilters) {
  const search = filters.search.trim().toLowerCase();
  return rows.filter(r => {
    const date = vendorCalendarDate(r.date);
    return (!filters.from || date >= filters.from) && (!filters.to || date <= filters.to)
      && (filters.status === 'all' || r.status === filters.status)
      && (filters.type === 'all' || r.type === filters.type)
      && (!search || [r.reference, r.description, r.adminBy, r.financeBy, r.procurementBy, r.initiatedBy, r.notes].join(' ').toLowerCase().includes(search));
  });
}

export function vendorStatementTotals(rows: VendorStatementRecord[]) {
  return rows.reduce((totals, r) => ({
    requested: totals.requested + r.requested, approved: totals.approved + r.approved,
    paid: totals.paid + r.paid, outstanding: totals.outstanding + r.outstanding,
  }), { requested: 0, approved: 0, paid: 0, outstanding: 0 });
}

export function vendorDateTime(value: string) {
  return value ? new Date(value).toLocaleString('en-GB', { timeZone: 'Africa/Kampala', dateStyle: 'medium', timeStyle: 'short' }) : 'Not recorded';
}
export const vendorLabel = (value: string) => value.replace(/_/g, ' ') || 'Not recorded';