import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import ActiveFilterChips from '@/components/admin/ActiveFilterChips';
import { useToast } from '@/hooks/use-toast';
import type { VendorAccount } from '@/hooks/useVendorAccounts';
import { emptyVendorFilters, filterVendorStatement, vendorDateTime, vendorLabel, vendorStatementRecords, vendorStatementTotals, type VendorStatementRecord } from '@/lib/vendorStatement';
import { printVendorStatement } from '@/utils/vendorStatementPdf';
import { printMealPaymentReceipt } from '@/utils/mealPaymentReceipt';

const money = (n: number) => `UGX ${n.toLocaleString('en-UG')}`;
const activeClass = 'border-primary ring-1 ring-primary/30';

export default function VendorStatement({ vendor, requests, payments, refreshing = false }: {
  vendor: VendorAccount; requests: any[]; payments: any[]; refreshing?: boolean;
}) {
  const { toast } = useToast();
  const [filters, setFilters] = useState(emptyVendorFilters);
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<VendorStatementRecord | null>(null);
  const [printing, setPrinting] = useState(false);
  const records = useMemo(() => vendorStatementRecords(requests, payments), [requests, payments]);
  const filtered = useMemo(() => filterVendorStatement(records, filters), [records, filters]);
  const totals = vendorStatementTotals(filtered);
  const invalidDates = Boolean(filters.from && filters.to && filters.from > filters.to);
  const totalPages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, totalPages - 1);
  const visible = filtered.slice(currentPage * 20, (currentPage + 1) * 20);
  const update = (key: keyof typeof filters, value: string) => { setFilters(f => ({ ...f, [key]: value })); setPage(0); };
  const activeFilters = Object.entries(filters).filter(([, value]) => value.trim() && value !== 'all').map(([key, value]) => ({
    key, label: ({ search: 'Search', from: 'From', to: 'To', status: 'Status', type: 'Type' } as Record<string, string>)[key], value: vendorLabel(value),
  }));
  const print = async (receipt?: string) => {
    setPrinting(true);
    try {
      if (receipt) await printMealPaymentReceipt(receipt);
      else await printVendorStatement(vendor, filtered, { ...filters });
    } catch (e) { toast({ title: 'Document not printed', description: e instanceof Error ? e.message : 'Please try again.', variant: 'destructive' }); }
    finally { setPrinting(false); }
  };

  return <div className="space-y-5">
    <div className="border-y py-4 space-y-4" aria-label="Account filters">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="font-semibold">Account filters</h4>
        <Button variant="outline" disabled={printing || refreshing || invalidDates || !filtered.length} onClick={() => print()}><Printer className="h-4 w-4 mr-2" />{printing ? 'Preparing…' : 'Print filtered statement'}</Button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
        <div className="space-y-1"><Label htmlFor="vendor-record-search">Item, reference or approver</Label><Input id="vendor-record-search" placeholder="Search account records" value={filters.search} className={filters.search.trim() ? activeClass : ''} onChange={e => update('search', e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="vendor-date-from">Record date from · Uganda</Label><Input id="vendor-date-from" type="date" value={filters.from} className={filters.from ? activeClass : ''} onChange={e => update('from', e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="vendor-date-to">Record date to · Uganda</Label><Input id="vendor-date-to" type="date" value={filters.to} className={filters.to ? activeClass : ''} onChange={e => update('to', e.target.value)} /></div>
        <div className="space-y-1"><Label>Status</Label><Select value={filters.status} onValueChange={value => update('status', value)}><SelectTrigger aria-label="Filter account status" className={filters.status !== 'all' ? activeClass : ''}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{[...new Set(records.map(r => r.status))].filter(Boolean).sort().map(s => <SelectItem key={s} value={s}>{vendorLabel(s)}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label>Record type</Label><Select value={filters.type} onValueChange={value => update('type', value)}><SelectTrigger aria-label="Filter account record type" className={filters.type !== 'all' ? activeClass : ''}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All types</SelectItem>{[...new Set(records.map(r => r.type))].sort().map(t => <SelectItem key={t} value={t}>{vendorLabel(t)}</SelectItem>)}</SelectContent></Select></div>
      </div>
      {invalidDates && <p role="alert" className="text-sm text-destructive">The end date must be on or after the start date.</p>}
      <ActiveFilterChips filters={(activeFilters! as any)} onClear={key => update(key as keyof typeof filters, key === 'status' || key === 'type' ? 'all' : '')} onClearAll={() => { setFilters(emptyVendorFilters); setPage(0); }} />
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-b pb-5">
      {([['Requested', 'requested'], ['Approved incl. charges', 'approved'], ['Recorded paid incl. charges', 'paid'], ['Approved outstanding incl. charges', 'outstanding']] as const).map(([label, key]) => <div key={key} className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className="text-lg font-semibold break-words">{money(totals[key])}</p></div>)}
    </div>
    <div className="flex flex-wrap justify-between gap-2"><h4 className="font-semibold">Account activity</h4><span className="text-sm text-muted-foreground">{filtered.length} of {records.length} records{refreshing ? ' · Refreshing…' : ''}</span></div>
    <div className="max-w-full overflow-x-auto border rounded-md">
      <table className="w-full text-sm min-w-[1060px]">
        <caption className="sr-only">Vendor requests and payment records, newest first</caption>
        <thead className="bg-muted text-muted-foreground"><tr>{['Record date / reference', 'Item / service', 'Status', 'Requested', 'Approved', 'Recorded paid', 'Outstanding', 'Approved by / released by', 'Details'].map(h => <th key={h} scope="col" className="p-3 text-left font-medium">{h}</th>)}</tr></thead>
        <tbody>{visible.map(r => <tr key={r.id} className="border-t align-top hover:bg-muted/40">
          <td className="p-3"><p className="whitespace-nowrap">{vendorDateTime(r.date)}</p><p className="text-xs text-muted-foreground break-all max-w-44 mt-1">{r.reference}</p></td>
          <td className="p-3 max-w-64"><p className="line-clamp-3 whitespace-pre-wrap break-words">{r.description || 'Not recorded'}</p><p className="text-xs text-muted-foreground mt-1">{vendorLabel(r.type)}</p></td>
          <td className="p-3"><Badge variant="outline" className="whitespace-normal">{vendorLabel(r.status)}</Badge>{r.paymentStatus && <p className="text-xs text-muted-foreground mt-1">Payout: {vendorLabel(r.paymentStatus)}</p>}</td>
          <td className="p-3 whitespace-nowrap">{r.source === 'request' ? money(r.requested) : '—'}</td>
          <td className="p-3 whitespace-nowrap">{r.source === 'request' ? money(r.approved) : '—'}</td>
          <td className="p-3 whitespace-nowrap font-medium">{money(r.paid)}</td>
          <td className="p-3 whitespace-nowrap">{r.source === 'request' ? money(r.outstanding) : '—'}</td>
          <td className="p-3 min-w-44 text-xs space-y-1"><p>Admin: {r.adminBy || 'Not recorded'}</p><p>Finance: {r.financeBy || 'Not recorded'}</p>{r.initiatedBy && <p>Initiated: {r.initiatedBy}</p>}</td>
          <td className="p-3"><Button variant="ghost" size="icon" title="View record details" aria-label={`View details for ${r.reference}`} onClick={() => setDetail(r)}><Eye className="h-4 w-4" /></Button></td>
        </tr>)}</tbody>
      </table>
      {!visible.length && <p className="p-6 text-sm text-muted-foreground">{records.length ? 'No account records match the selected filters.' : 'No requests or payments are attached to this vendor account.'}</p>}
    </div>
    <p className="text-xs text-muted-foreground">Amounts are in UGX. Approved, paid and outstanding amounts include recorded charges. Request dates are not payment dates.</p>
    <div className="flex items-center justify-end gap-2"><Button variant="outline" size="icon" aria-label="Previous account records" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="h-4 w-4" /></Button><span className="text-sm">Page {currentPage + 1} of {totalPages}</span><Button variant="outline" size="icon" aria-label="Next account records" disabled={currentPage + 1 >= totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight className="h-4 w-4" /></Button></div>
    <Dialog open={Boolean(detail)} onOpenChange={value => { if (!value) setDetail(null); }}><DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>Vendor account record</DialogTitle></DialogHeader>{detail && <div className="space-y-4">
      <div><p className="font-semibold break-all">{detail.reference}</p><p className="text-sm text-muted-foreground">{vendor.name} · {vendor.vendor_number}</p></div>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        {[
          ['Record date · Uganda', vendorDateTime(detail.date)], ['Type', vendorLabel(detail.type)], ['Status', vendorLabel(detail.status)],
          ['Requested', detail.source === 'request' ? money(detail.requested) : 'Not recorded'], ['Approved incl. charges', detail.source === 'request' ? money(detail.approved) : 'Not recorded'],
          ['Recorded paid incl. charges', money(detail.paid)], ['Outstanding incl. charges', detail.source === 'request' ? money(detail.outstanding) : 'Not recorded'],
          ['Procurement reviewed by', detail.procurementBy || 'Not recorded'], ['Procurement decision', vendorLabel(detail.procurementDecision)], ['Procurement date · Uganda', vendorDateTime(detail.procurementDate)],
          ['Admin approved by', detail.adminBy || 'Not recorded'], ['Finance released by', detail.financeBy || 'Not recorded'], ['Payment initiated by', detail.initiatedBy || 'Not recorded'],
          ['Payment method', vendorLabel(detail.method)], ['Payout status', vendorLabel(detail.paymentStatus)], ['Payment reference', detail.paymentReference || 'Not recorded'],
        ].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words">{value}</dd></div>)}
      </dl>
      <div className="border-t pt-3"><h5 className="text-sm font-semibold">Items / service details</h5><p className="text-sm whitespace-pre-wrap break-words mt-1">{detail.description || 'Not recorded'}</p></div>
      {detail.notes && <div><h5 className="text-sm font-semibold">Review notes</h5><p className="text-sm whitespace-pre-wrap break-words">{detail.notes}</p></div>}
      {detail.rejection && <div><h5 className="text-sm font-semibold">Rejection reason</h5><p className="text-sm whitespace-pre-wrap break-words">{detail.rejection}</p></div>}
      {detail.type === 'meal_plan' && detail.status === 'paid' && <Button variant="outline" disabled={printing} onClick={() => print(detail.id.slice('request:'.length))}><Printer className="h-4 w-4 mr-2" />Print payment receipt</Button>}
    </div>}</DialogContent></Dialog>
  </div>;
}