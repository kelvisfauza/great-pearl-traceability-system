import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Wallet, RefreshCw, Loader2, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type Salary = { id: string; employee_name: string; payment_month: string; payment_label: string | null; gross_salary: number; advance_deduction: number; net_salary: number; approved_by: string | null; processed_by: string | null; notes: string | null };
type Outcome = { ok?: boolean; error?: string };

const DEFAULT_DECLINE_REASON = 'Paid outside the system';
const money = (value: number) => `UGX ${Number(value).toLocaleString()}`;
const monthTime = (label: string) => Date.parse(`1 ${label}`) || 0;
const message = (e: unknown) => (e instanceof Error ? e.message : (e as { message?: string })?.message) || 'Please try again.';

export default function FinanceSalaryPayments() {
  const [rows, setRows] = useState<Salary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Salary | null>(null);
  const [declining, setDeclining] = useState<Salary | null>(null);
  const [reason, setReason] = useState(DEFAULT_DECLINE_REASON);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await supabase.from('employee_salary_payments').select('id,employee_name,payment_month,payment_label,gross_salary,advance_deduction,net_salary,approved_by,processed_by,notes').in('status', ['pending_finance', 'processing']).order('created_at');
    if (result.error) setError(result.error.message);
    else setRows(result.data as Salary[]);
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  // The newest month in the queue is the current payroll; anything older is a salary that was never released.
  const newestMonth = useMemo(() => Math.max(0, ...rows.map(r => monthTime(r.payment_month))), [rows]);

  const pay = async () => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      const result = await supabase.rpc('finance_release_salary', { p_payment_id: selected.id });
      if (result.error) throw result.error;
      const data = result.data as Outcome;
      if (!data?.ok) throw new Error(data?.error || 'Salary release failed');
      void supabase.functions.invoke('send-payroll-payment-emails', { body: { paymentIds: [selected.id] } }).then(r => {
        if (r.error || r.data?.ok === false || r.data?.failed?.length) toast({ title: 'Salary paid, but the email/SMS did not go', description: 'The salary is paid. The notice can be sent again later.', variant: 'destructive' });
      });
      toast({ title: 'Salary credited to wallet', description: `${selected.employee_name}: ${money(selected.net_salary)}` });
      setSelected(null);
      await load();
    } catch (e) {
      toast({ title: 'Salary not released', description: message(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const decline = async () => {
    if (!declining || busy) return;
    const why = reason.trim();
    if (why.length < 3) { toast({ title: 'Give a reason', description: 'Say why this salary is not being paid through the system.', variant: 'destructive' }); return; }
    setBusy(true);
    try {
      const result = await supabase.rpc('finance_decline_salary', { p_payment_id: declining.id, p_reason: why });
      if (result.error) throw result.error;
      const data = result.data as Outcome;
      if (!data?.ok) throw new Error(data?.error || 'Salary was not declined');
      toast({ title: 'Salary declined', description: `${declining.employee_name}, ${declining.payment_month}: ${money(declining.net_salary)} stays in the treasury.` });
      setDeclining(null);
      await load();
    } catch (e) {
      toast({ title: 'Salary not declined', description: message(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4" aria-label="Salary wallet payments">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold flex items-center gap-2"><Wallet className="h-5 w-5 text-primary" />HR-approved salaries <span className="text-muted-foreground">({rows.length})</span></h2>
        <Button variant="outline" size="icon" title="Refresh salaries" aria-label="Refresh salaries" onClick={() => void load()} disabled={loading}><RefreshCw className="h-4 w-4" /></Button>
      </div>
      {error ? <p role="alert" className="text-destructive">{error}</p> : loading ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : rows.length === 0 ? <p className="text-muted-foreground text-sm">No salaries awaiting Finance.</p> : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Employee / Month</TableHead><TableHead>HR approval</TableHead><TableHead>Gross</TableHead><TableHead>Net to wallet</TableHead><TableHead>Decision</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map(r => {
                const earlier = monthTime(r.payment_month) < newestMonth;
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <span className="font-medium">{r.employee_name}</span>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant={earlier ? 'destructive' : 'secondary'}>{earlier ? `Still unpaid from ${r.payment_month}` : r.payment_month}</Badge>
                        <span>{r.payment_label}</span>
                      </div>
                    </TableCell>
                    <TableCell>{r.approved_by || r.processed_by || '—'}</TableCell>
                    <TableCell>{money(r.gross_salary)}</TableCell>
                    <TableCell className="font-semibold">{money(r.net_salary)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => setSelected(r)}><Wallet className="h-4 w-4 mr-2" />Approve & pay</Button>
                        <Button size="sm" variant="outline" className="text-destructive" onClick={() => { setReason(DEFAULT_DECLINE_REASON); setDeclining(r); }}><X className="h-4 w-4 mr-2" />Decline</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={open => { if (!open && !busy) setSelected(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Approve salary wallet payment</DialogTitle></DialogHeader>
          {selected && (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <dt>Employee</dt><dd>{selected.employee_name}</dd>
              <dt>Month</dt><dd>{selected.payment_month}</dd>
              <dt>Gross</dt><dd>{money(selected.gross_salary)}</dd>
              <dt>Advance (taken from wallet after payment)</dt><dd>{money(selected.advance_deduction)}</dd>
              <dt>Wallet credit</dt><dd className="font-semibold">{money(selected.net_salary)}</dd>
              {selected.notes && <><dt>Notes</dt><dd className="break-words">{selected.notes}</dd></>}
            </dl>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setSelected(null)}>Cancel</Button>
            <Button onClick={() => void pay()} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Wallet className="h-4 w-4 mr-2" />}Confirm wallet payment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!declining} onOpenChange={open => { if (!open && !busy) setDeclining(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Decline this salary</DialogTitle>
            <DialogDescription>The salary is removed from this list and nothing is paid into the wallet. The money stays in the treasury.</DialogDescription>
          </DialogHeader>
          {declining && (
            <div className="space-y-4 text-sm">
              <dl className="grid grid-cols-2 gap-3">
                <dt>Employee</dt><dd>{declining.employee_name}</dd>
                <dt>Month</dt><dd>{declining.payment_month}</dd>
                <dt>Not paid to wallet</dt><dd className="font-semibold">{money(declining.net_salary)}</dd>
              </dl>
              <div className="space-y-2">
                <Label htmlFor="salary-decline-reason">Reason</Label>
                <Textarea id="salary-decline-reason" value={reason} maxLength={300} onChange={e => setReason(e.target.value)} disabled={busy} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setDeclining(null)}>Keep waiting</Button>
            <Button variant="destructive" onClick={() => void decline()} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <X className="h-4 w-4 mr-2" />}Decline salary</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
