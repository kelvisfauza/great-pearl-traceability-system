import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, Gift } from 'lucide-react';
import { christmasGiftAmount } from '@/lib/christmasGiftRules';
import { ChristmasGiftAward, useChristmasGift } from '@/hooks/useChristmasGift';
import { toast } from 'sonner';

type Staff = { id: string; name: string };
type SavedVoucher = { id: string; employee_id: string; employee_name: string; voucher_amount: number; performance_rank: number; performance_score: number; status: string };
const fmt = (n: number) => `UGX ${n.toLocaleString()}`;
const labels = { pending_finance: 'Waiting for Finance', ready: 'Approved · opens 18 December', paid: 'Credited to wallet', rejected: 'Rejected' };

export default function ChristmasGiftAwards() {
  const { isAdmin, hasPermission, user, employee } = useAuth();
  const admin = isAdmin();
  const processor = admin || hasPermission('Finance:process') || hasPermission('Finance:approve');
  const mine = useChristmasGift();
  const [awards, setAwards] = useState<ChristmasGiftAward[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [who, setWho] = useState('');
  const [score, setScore] = useState('');
  const [evidence, setEvidence] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [vouchers, setVouchers] = useState<SavedVoucher[]>([]);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const amount = score !== '' && Number.isFinite(Number(score)) && Number(score) >= 0 && Number(score) <= 100 ? christmasGiftAmount(Number(score)) : null;
  const load = useCallback(async () => {
    if (!processor) return;
    const { data, error: readError } = await supabase.from('christmas_gift_awards').select('*').eq('year', 2026).order('created_at', { ascending: false }).range(0, 999);
    if (readError) { setError(readError.message); return; }
    // Only administrators may read staff records, so Finance approvers get the names from the staff directory.
    // A failed name read never hides the gifts themselves.
    const { data: people, error: peopleError } = admin
      ? await supabase.from('employees').select('id,name').ilike('status', 'active').or('disabled.is.null,disabled.eq.false').order('name').range(0, 999)
      : await supabase.rpc('get_employee_directory');
    if (peopleError && admin) { setError(peopleError.message); return; }
    setAwards(data as ChristmasGiftAward[]); setStaff((people || []).map(p => ({ id: p.id, name: p.name }))); setError(null);
    if (!admin) return;
    // Saved vouchers are shown for review only; nothing here pays or claims them.
    const { data: saved, error: savedError } = await supabase.from('christmas_vouchers').select('id,employee_id,employee_name,voucher_amount,performance_rank,performance_score,status').eq('year', 2026).order('performance_rank').range(0, 999);
    if (savedError) { setVoucherError(savedError.message); return; }
    setVouchers((saved || []) as SavedVoucher[]); setVoucherError(null);
  }, [processor, admin]);
  useEffect(() => { void load(); }, [load]);
  const act = async (action: 'review' | 'approve' | 'reject', id?: string) => {
    setBusy(true);
    try {
      const { data, error: actionError } = await supabase.rpc('christmas_gift_action', ((action === 'review' ? { p_action: action, p_employee_id: who, p_score: Number(score), p_evidence: evidence.trim() } : { p_action: action, p_award_id: id })! as any));
      const result = data as { ok?: boolean; error?: string } | null;
      if (actionError || !result?.ok) throw new Error(actionError?.message || result?.error || 'Gift decision could not be saved');
      toast.success(action === 'review' ? 'Assessment sent to Finance' : action === 'approve' ? 'Gift approved; no wallet credit until it is opened' : 'Gift rejected');
      if (action === 'review') { setWho(''); setScore(''); setEvidence(''); }
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Gift decision could not be saved'); }
    finally { setBusy(false); }
  };
  if (!processor) return <section className="space-y-3"><h2 className="text-xl font-semibold">My Christmas gift</h2><p>{mine.award ? labels[mine.award.status] : 'Awaiting management assessment'}</p>{mine.award?.status === 'paid' && <p>{fmt(mine.award.amount)} · {mine.award.reference}</p>}<p className="text-sm text-muted-foreground">2026 performance · Gifts open 18 December</p><Button onClick={() => window.dispatchEvent(new Event('open-christmas-gift'))}>View my gift</Button>{mine.error && <p role="alert" className="text-destructive">{mine.error}</p>}</section>;
  return <section className="max-w-5xl space-y-6">
    <header className="flex items-center justify-between gap-3"><div><h2 className="text-2xl font-semibold flex items-center gap-2"><Gift className="h-6 w-6" />Christmas Gifts 2026</h2><p className="text-sm text-muted-foreground">Full-year management assessment · General Account · Opens 18 December</p></div><Button variant="outline" size="icon" aria-label="Refresh gifts" onClick={load}><RefreshCw className="h-4 w-4" /></Button></header>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {admin && <form className="grid gap-4 sm:grid-cols-2 border-b pb-6" onSubmit={e => { e.preventDefault(); void act('review'); }}>
      <div className="space-y-2"><Label>Employee</Label><Select value={who} onValueChange={setWho}><SelectTrigger><SelectValue placeholder="Choose employee" /></SelectTrigger><SelectContent>{staff.filter(s => s.id !== employee?.id && !awards.some(a => a.employee_id === s.id)).map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2"><Label htmlFor="gift-score">Approved performance score (%)</Label><Input id="gift-score" type="number" min="0" max="100" step="0.01" value={score} onChange={e => setScore(e.target.value)} required /></div>
      <div className="space-y-2 sm:col-span-2"><Label htmlFor="gift-evidence">2026 assessment and supporting evidence</Label><Textarea id="gift-evidence" value={evidence} onChange={e => setEvidence(e.target.value)} minLength={10} maxLength={5000} required rows={3} /></div>
      <p className="font-semibold self-center">Gift: {amount === null ? 'Not assessed' : fmt(amount)}</p><Button type="submit" disabled={busy || !who || amount === null || evidence.trim().length < 10}>Submit to Finance</Button>
    </form>}
    <div className="divide-y">{awards.length === 0 && !error && <p className="py-4 text-muted-foreground">No 2026 gift assessments submitted.</p>}{awards.map(a => <article key={a.id} className="py-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{staff.find(s => s.id === a.employee_id)?.name || 'Employee'} · {a.performance_score}% · {fmt(a.amount)}</h3><Badge variant="outline">{labels[a.status]}</Badge></div>
      <p className="text-sm whitespace-pre-wrap break-words">{a.review_evidence}</p><p className="text-xs text-muted-foreground">Reviewed by {a.reviewed_email}</p>
      {a.reference && <p className="text-xs break-all">Wallet reference: {a.reference}</p>}
      {a.status === 'pending_finance' && a.reviewed_by !== user?.id && a.employee_id !== employee?.id && <div className="flex gap-2"><Button disabled={busy} onClick={() => act('approve', a.id)}>Approve gift</Button><Button variant="outline" disabled={busy} onClick={() => act('reject', a.id)}>Reject</Button></div>}
    </article>)}</div>
    {admin && <div className="space-y-3 border-t pt-6">
      <div><h3 className="text-lg font-semibold">Saved 2026 vouchers</h3><p className="text-sm text-muted-foreground">Earlier voucher records, shown for review only. They are not paid from here; a gift is paid only after an assessment above is approved.</p></div>
      {voucherError && <p role="alert" className="text-destructive">Saved vouchers could not be loaded: {voucherError}</p>}
      {!voucherError && vouchers.length === 0 && <p className="text-muted-foreground">No saved 2026 vouchers.</p>}
      {vouchers.length > 0 && <>
        <p className="text-sm font-medium">{vouchers.length} vouchers · {fmt(vouchers.reduce((t, v) => t + v.voucher_amount, 0))} in total</p>
        <ul className="divide-y">{vouchers.map(v => {
          const assessed = awards.some(a => a.employee_id === v.employee_id);
          const canAssess = !assessed && v.employee_id !== employee?.id && staff.some(s => s.id === v.employee_id);
          return <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div><p className="font-medium">{v.performance_rank}. {v.employee_name}</p><p className="text-sm text-muted-foreground">Saved score {v.performance_score}% · {fmt(v.voucher_amount)}</p></div>
            <div className="flex items-center gap-2"><Badge variant="outline">{assessed ? 'Assessment submitted' : v.status === 'pending' ? 'Not paid' : v.status}</Badge>{canAssess && <Button type="button" size="sm" variant="outline" onClick={() => { setWho(v.employee_id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Assess {v.employee_name}</Button>}</div>
          </li>;
        })}</ul>
      </>}
    </div>}
  </section>;
}