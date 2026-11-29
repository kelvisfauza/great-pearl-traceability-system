import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ClipboardPlus, Loader2, RefreshCw, AlertCircle } from 'lucide-react';
import { kampalaDate, linkedPatriciaSalaryTotals, patriciaHistoryMonths, patriciaMonthSummary, type CookingSalaryRequest, PATRICIA_MONTHLY_CAP, PATRICIA_INSTALMENT } from '@/lib/patriciaSalary';

type Instalment = {
  id: string; amount: number; instalment_number: number; paid_on: string;
  payment_reference: string; notes: string; recorded_by_name: string; created_at: string;
};
type SalaryWaiver = { salary_month: string; amount: number; reason: string; approved_by: string; created_at: string };
const money = (amount: number) => `UGX ${amount.toLocaleString('en-UG')}`;
const salaryMonthLabel = (month: string) => new Date(`${month}-01T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'Africa/Kampala' });
const monthStatuses: Record<string, string> = { closed: 'Salary complete', outstanding: 'Outstanding', needs_review: 'Needs reconciliation', over_cap: 'Over monthly cap' };

export default function PatriciaSalaryTracker() {
  const { user } = useAuth();
  const today = kampalaDate();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [open, setOpen] = useState(false);
  const [paidOn, setPaidOn] = useState(today);
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submissionId, setSubmissionId] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const { toast } = useToast();
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['patricia-salary-tracker', user?.id, month],
    queryFn: async () => {
      const { data: allowed, error: accessError } = await supabase.rpc('can_track_patricia_salary');
      if (accessError) throw accessError;
      if (!allowed) throw new Error('Only authorised HR, Finance and administrators can access this salary tracker.');
      const { data: rows, error: readError } = await supabase.from('patricia_salary_instalments')
        .select('*').eq('salary_month', `${month}-01`).order('instalment_number');
      if (readError) throw readError;
      const entries = (rows || []) as Instalment[];
      const { data: cooking, error: cookingError } = await supabase.rpc('patricia_cooking_requests', { p_month: `${month}-01` });
      if (cookingError) throw cookingError;
      const sources = (cooking || []) as unknown as CookingSalaryRequest[];
      const { data: waivers, error: waiverError } = await supabase.from('patricia_salary_waivers').select('*').eq('salary_month', `${month}-01`);
      if (waiverError) throw waiverError;
      const savedWaivers = (waivers || []) as SalaryWaiver[];
      const waived = savedWaivers.reduce((sum, waiver) => sum + Number(waiver.amount), 0);
      return { entries, sources, waivers: savedWaivers, totals: linkedPatriciaSalaryTotals(entries, sources, waived) };
    },
    enabled: !!user && /^\d{4}-\d{2}$/.test(month),
    retry: false,
    refetchInterval: 30000,
  });

  const historyMonths = patriciaHistoryMonths(today);
  const history = useQuery({
    queryKey: ['patricia-salary-history', user?.id, today.slice(0, 7)],
    enabled: !!user && !!data && !error,
    retry: false,
    refetchInterval: 60000,
    queryFn: async () => {
      const earliest = historyMonths[historyMonths.length - 1];
      const { data: rows, error: historyError } = await supabase.from('patricia_salary_instalments')
        .select('*').gte('salary_month', `${earliest}-01`).lte('salary_month', `${historyMonths[0]}-01`).order('salary_month', { ascending: false });
      if (historyError) throw historyError;
      const entries = (rows || []) as (Instalment & { salary_month: string })[];
      const { data: waivers, error: waiverError } = await supabase.from('patricia_salary_waivers').select('*')
        .gte('salary_month', `${earliest}-01`).lte('salary_month', `${historyMonths[0]}-01`);
      if (waiverError) throw waiverError;
      const savedWaivers = (waivers || []) as SalaryWaiver[];
      const months = await Promise.all(historyMonths.map(async salaryMonth => {
        const { data: cooking, error: cookingError } = await supabase.rpc('patricia_cooking_requests', { p_month: `${salaryMonth}-01` });
        if (cookingError) throw cookingError;
        const sources = (cooking || []) as unknown as CookingSalaryRequest[];
        const savedEntries = entries.filter(entry => entry.salary_month.slice(0, 7) === salaryMonth);
        const monthWaivers = savedWaivers.filter(waiver => waiver.salary_month.slice(0, 7) === salaryMonth);
        const waived = monthWaivers.reduce((sum, waiver) => sum + Number(waiver.amount), 0);
        return { month: salaryMonth, hasRecords: sources.length > 0 || savedEntries.length > 0 || monthWaivers.length > 0, ...patriciaMonthSummary(savedEntries, sources, waived) };
      }));
      return months.filter(item => item.hasRecords || item.month === today.slice(0, 7));
    },
  });

  const startRecord = () => {
    setPaidOn(month === today.slice(0, 7) ? today : `${month}-01`);
    setReference(''); setNotes(''); setConfirmed(false); setSaveError('');
    setSubmissionId(crypto.randomUUID()); setOpen(true);
  };
  const save = async () => {
    if (saving || !confirmed || !paidOn.startsWith(`${month}-`) || paidOn > today || reference.trim().length < 3) return;
    setSaving(true); setSaveError('');
    try {
      const { error: recordError } = await supabase.rpc('record_patricia_salary_instalment', {
        p_paid_on: paidOn, p_reference: reference.trim(), p_notes: notes, p_submission_id: submissionId,
      });
      if (recordError) throw recordError;
      setOpen(false);
      await Promise.all([refetch(), history.refetch()]);
      toast({ title: 'Salary instalment recorded', description: `${money(PATRICIA_INSTALMENT)} recorded. No money was sent.` });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : (e as { message?: string })?.message || 'Could not save this record. Retry with the same details.');
    } finally { setSaving(false); }
  };

  return <section className="space-y-6 py-4">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-2"><h2 className="text-2xl font-semibold">Biira Patricia · Salary</h2><Badge variant="outline">Record only</Badge></div>
      <div className="flex flex-wrap items-end gap-2">
        <div><Label htmlFor="patricia-salary-month">Salary month</Label><Input id="patricia-salary-month" type="month" value={month} max={today.slice(0, 7)} onChange={e => { if (e.target.value) setMonth(e.target.value); }} className="w-44" /></div>
        <Button variant="outline" size="icon" aria-label="Refresh Patricia salary" title="Refresh" onClick={() => { void refetch(); void history.refetch(); }} disabled={isFetching || history.isFetching}><RefreshCw className={`h-4 w-4 ${isFetching || history.isFetching ? 'animate-spin' : ''}`} /></Button>
        <Button onClick={startRecord} disabled={!data || !!error || isFetching || data.totals.remainingInstalments === 0 || month > today.slice(0, 7)}><ClipboardPlus className="mr-2 h-4 w-4" />Record paid instalment</Button>
      </div>
    </div>
    {error ? <div role="alert" className="flex items-start gap-2 border border-destructive p-4 text-destructive"><AlertCircle className="mt-1 h-4 w-4 shrink-0" /><span>{error instanceof Error ? error.message : 'Salary records could not be loaded.'}</span></div> : isLoading ? <div role="status" className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading salary records…</div> : data && <>
      <dl className="grid grid-cols-1 gap-4 border-y py-5 sm:grid-cols-2 xl:grid-cols-4">
        <div><dt className="text-sm text-muted-foreground">Monthly salary cap</dt><dd className="mt-1 text-xl font-semibold">{money(PATRICIA_MONTHLY_CAP)}</dd></div>
        <div><dt className="text-sm text-muted-foreground">Recorded paid</dt><dd className="mt-1 text-xl font-semibold text-primary">{money(data.totals.paid)}</dd></div>
        <div><dt className="text-sm text-muted-foreground">Approved waiver · Not paid</dt><dd className="mt-1 text-xl font-semibold">{money(data.totals.waived)}</dd></div>
        <div><dt className="text-sm text-muted-foreground">Outstanding</dt><dd className="mt-1 text-xl font-semibold">{money(data.totals.outstanding)}</dd></div>
      </dl>
      {data.waivers.map(waiver => <div key={waiver.salary_month} className="space-y-1 border-l-2 border-primary pl-3 text-sm"><p className="font-semibold">{salaryMonthLabel(month)} waiver: {money(Number(waiver.amount))}</p><p>{waiver.reason}</p><p className="text-muted-foreground">Approved by {waiver.approved_by} · {new Date(waiver.created_at).toLocaleDateString('en-GB', { timeZone: 'Africa/Kampala' })}</p></div>)}
      <div className="space-y-3">
        <h3 className="font-semibold">Cooking salary history · Last 12 months</h3>
        {history.error ? <p role="alert" className="text-destructive">Salary history could not be loaded. Refresh to try again.</p> : history.isLoading ? <p role="status" className="text-muted-foreground">Loading monthly history…</p> : <Table><TableHeader><TableRow><TableHead>Salary month</TableHead><TableHead>Confirmed salary paid</TableHead><TableHead>Waived · Not paid</TableHead><TableHead>Pending salary</TableHead><TableHead>Outstanding</TableHead><TableHead>Status</TableHead></TableRow></TableHeader><TableBody>
          {history.data?.map(item => <TableRow key={item.month} className={item.month === month ? 'bg-muted/50' : undefined}><TableCell><Button variant="link" className="h-auto p-0 text-left whitespace-normal" onClick={() => setMonth(item.month)}>{salaryMonthLabel(item.month)}</Button></TableCell><TableCell className="whitespace-nowrap">{money(item.paid)}</TableCell><TableCell className="whitespace-nowrap">{money(item.waived)}</TableCell><TableCell className="whitespace-nowrap">{money(item.pendingSalary)}</TableCell><TableCell className="whitespace-nowrap">{money(item.outstanding)}</TableCell><TableCell><Badge variant={item.status === 'closed' ? 'default' : 'outline'}>{item.status === 'closed' && item.waived > 0 ? 'Closed with waiver' : monthStatuses[item.status]}</Badge>{item.reviewCount > 0 && <div className="mt-1 text-xs text-destructive">{item.reviewCount} unconfirmed cooking {item.reviewCount === 1 ? 'payment' : 'payments'}</div>}</TableCell></TableRow>)}
        </TableBody></Table>}
      </div>
      {data.totals.excess > 0 && <p role="alert" className="text-destructive">Recorded salary plus approved waiver exceeds the monthly cap by {money(data.totals.excess)}.</p>}
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Vendor cooking payments · VND-00000016</h3><Badge variant="outline">Salary paid: {money(data.totals.vendorPaid)}</Badge></div>
      <Table><TableHeader><TableRow><TableHead>Request</TableHead><TableHead>Status</TableHead><TableHead>Requested</TableHead><TableHead>Vendor paid</TableHead><TableHead>Salary</TableHead><TableHead>Charges</TableHead><TableHead>Salary paid</TableHead><TableHead>Payment reference</TableHead></TableRow></TableHeader><TableBody>
        {data.sources.map(source => <TableRow key={source.id}><TableCell className="max-w-60 break-words">{source.paper_document_number || source.invoice_number || source.id}<div className="text-xs text-muted-foreground">{source.request_type.replace(/_/g, ' ')}</div><div className="text-xs whitespace-pre-wrap">{source.description}</div></TableCell><TableCell><Badge variant="outline">{source.status.replace(/_/g, ' ')}</Badge>{source.needs_review && <div className="text-xs text-destructive">Salary split needs review</div>}</TableCell><TableCell className="whitespace-nowrap">{money(source.requested_amount)}</TableCell><TableCell className="whitespace-nowrap">{money(source.recorded_paid_amount)}</TableCell><TableCell className="whitespace-nowrap">{source.salary_amount == null ? 'Unconfirmed' : money(source.salary_amount)}</TableCell><TableCell className="whitespace-nowrap">{source.charge_amount == null ? 'Unconfirmed' : money(source.charge_amount)}</TableCell><TableCell className="whitespace-nowrap">{money(source.paid_salary_amount)}</TableCell><TableCell className="max-w-60 break-words">{source.payment_references.join(', ') || '—'}{source.last_paid_at && <div className="text-xs text-muted-foreground">{new Date(source.last_paid_at).toLocaleDateString('en-GB', { timeZone: 'Africa/Kampala' })}</div>}</TableCell></TableRow>)}
        {!data.sources.length && <TableRow><TableCell colSpan={8} className="text-muted-foreground">No cooking food requests linked to Patricia’s vendor account for this month.</TableCell></TableRow>}
      </TableBody></Table>
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Separately recorded instalments</h3><Badge variant={data.totals.remainingInstalments ? 'secondary' : 'default'}>{data.totals.remainingInstalments} instalments remaining</Badge></div>
      <Table><TableHeader><TableRow><TableHead>Instalment</TableHead><TableHead>Amount</TableHead><TableHead>Paid date</TableHead><TableHead>Reference</TableHead><TableHead>Recorded by</TableHead></TableRow></TableHeader><TableBody>
        {data.entries.map(entry => {
          return <TableRow key={entry.id}><TableCell>{entry.instalment_number}<div className="text-xs text-muted-foreground">Recorded paid</div></TableCell><TableCell className="whitespace-nowrap">{money(PATRICIA_INSTALMENT)}</TableCell><TableCell className="whitespace-nowrap">{entry.paid_on}</TableCell><TableCell className="max-w-60 break-words">{entry.payment_reference}{entry.notes && <div className="mt-1 text-xs text-muted-foreground">{entry.notes}</div>}</TableCell><TableCell className="max-w-48 break-words">{entry.recorded_by_name}<div className="text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleString('en-GB', { timeZone: 'Africa/Kampala' })}</div></TableCell></TableRow>;
        })}
        {!data.entries.length && <TableRow><TableCell colSpan={5} className="text-muted-foreground">No separately recorded instalments this month.</TableCell></TableRow>}
      </TableBody></Table>
    </>}
    <Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}><DialogContent><DialogHeader><DialogTitle>Record Patricia’s paid instalment</DialogTitle></DialogHeader>
      <dl className="flex justify-between border-y py-3"><dt>Instalment amount</dt><dd className="font-semibold">{money(PATRICIA_INSTALMENT)}</dd></dl>
      <div className="space-y-2"><Label htmlFor="patricia-paid-date">Paid date</Label><Input id="patricia-paid-date" type="date" min={`${month}-01`} max={month === today.slice(0, 7) ? today : `${month}-${new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()}`} value={paidOn} onChange={e => setPaidOn(e.target.value)} disabled={saving} /></div>
      <div className="space-y-2"><Label htmlFor="patricia-payment-reference">Payment / receipt reference</Label><Input id="patricia-payment-reference" value={reference} onChange={e => setReference(e.target.value)} maxLength={120} disabled={saving} /></div>
      <div className="space-y-2"><Label htmlFor="patricia-payment-notes">Notes (optional)</Label><Textarea id="patricia-payment-notes" value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} disabled={saving} /></div>
      <div className="flex items-center gap-2"><Checkbox id="patricia-paid-confirm" checked={confirmed} onCheckedChange={value => setConfirmed(value === true)} disabled={saving} /><Label htmlFor="patricia-paid-confirm">This payment has already been made.</Label></div>
      {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
      <DialogFooter><Button variant="outline" disabled={saving} onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => void save()} disabled={saving || !confirmed || reference.trim().length < 3 || !paidOn.startsWith(`${month}-`) || paidOn > today}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ClipboardPlus className="mr-2 h-4 w-4" />}Save record</Button></DialogFooter>
    </DialogContent></Dialog>
  </section>;
}