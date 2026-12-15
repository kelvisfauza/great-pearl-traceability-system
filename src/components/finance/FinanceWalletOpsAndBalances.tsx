import { invokeFinanceFunction } from '@/lib/invokeFinanceFunction';
import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Landmark, RefreshCw, Send, XCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import PartPayControl from '@/components/finance/PartPayControl';
import { waitForFunds } from '@/lib/waitForFunds';
import { ReleaseReceiptDialog } from '@/components/finance/ReleaseReceiptDialog';
import type { ReleaseReceiptData } from '@/utils/financeReleaseReceipt';

const fmt = (n: number) => `UGX ${Math.round(Number(n || 0)).toLocaleString()}`;

/** Finance view: live provider balances + admin wallet operations awaiting Finance release. */
export const FinanceWalletOpsAndBalances: React.FC = () => {
  const [ov, setOv] = useState<any>(null);
  const [ops, setOps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [iws, setIws] = useState<any[]>([]);
  const [iwRecent, setIwRecent] = useState<any[]>([]);
  const [iwRejecting, setIwRejecting] = useState<string | null>(null);
  const [iwReason, setIwReason] = useState('');
  const [receipt, setReceipt] = useState<ReleaseReceiptData | null>(null);
  const [iwWait, setIwWait] = useState<Record<string, number>>({});
  const [showAllIw, setShowAllIw] = useState(false);
  const [showAllOps, setShowAllOps] = useState(false);
  const [forms, setForms] = useState<Record<string, any>>({});
  const setForm = (id: string, patch: any) => setForms((x) => ({ ...x, [id]: { ...(x[id] || {}), ...patch } }));

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    if (!quiet) {
      const sync = await invokeFinanceFunction('sync-yo-balance');
      if (sync.error || sync.data?.ok === false) toast.error(sync.data?.error || 'Could not refresh Yo balance. Please try again.');
    }
    const [{ data: o }, { data: l }, { data: iw }] = await Promise.all([
      (supabase as any).rpc('get_treasury_accounts_overview'),
      supabase.functions.invoke('admin-wallet-operation', { body: { action: 'finance_list' } }),
      supabase.functions.invoke('dispatch-gosente-instant', { body: { action: 'finance_list', instant_withdrawal_id: 'x' } }),
    ]);
    setIws(iw?.ok ? iw.withdrawals : []);
    setIwRecent(iw?.ok ? (iw.recent || []) : []);
    setOv(o?.ok ? o : null);
    setOps(l?.ok ? l.operations : []);
    setLoading(false);
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => load(true), 30000);
    const onFocus = () => load(true);
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [load]);

  const rejectIw = async (w: any) => {
    if (!iwReason.trim()) { toast.error('Give a reason'); return; }
    setBusy(w.id);
    const { data, error } = await supabase.functions.invoke('dispatch-gosente-instant', { body: { instant_withdrawal_id: w.id, action: 'finance_reject', reason: iwReason } });
    setBusy(null);
    if (error || !data?.ok) { toast.error(data?.error || error?.message || 'Reject failed'); return; }
    toast.success(`Rejected — UGX ${Number(data.refunded || 0).toLocaleString()} returned to wallet`);
    setIwRejecting(null); setIwReason(''); load(true);
  };

  const release = async (op: any) => {
    const isW = op.operation_type === 'withdraw';
    const f = forms[op.id] || {};
    const method = isW ? (f.method || op.payout_provider || 'cash') : undefined;
    if (isW && (method === 'gosentepay' || method === 'yo') && !(f.phone ?? op.destination_phone)) { toast.error('Enter the mobile money number'); return; }
    if (isW && method === 'bank' && (!f.bank_name || !f.account_number || !f.account_name)) { toast.error('Enter bank name, account number and account name'); return; }
    setBusy(op.id);
    const { data, error } = await supabase.functions.invoke('admin-wallet-operation', { body: {
      action: 'finance_release', operation_id: op.id,
      ...(isW ? { payout_method: method, destination_phone: f.phone ?? op.destination_phone, bank_name: f.bank_name, branch: f.branch, account_number: f.account_number, account_name: f.account_name } : {}),
    } });
    setBusy(null);
    if (error || !data?.ok) { toast.error(data?.error || error?.message || 'Release failed'); return; }
    if (data.bank) { toast.success(`Sent to admin for bank payment — Ref ${data.reference}`); load(); return; }
    op = { ...op, payout_provider: method || op.payout_provider, destination_phone: method === 'cash' ? null : (f.phone ?? op.destination_phone) };
    const { data: s } = await supabase.auth.getSession();
    setReceipt({
      reference: data.reference || op.id.slice(0, 8), title: `Admin wallet ${op.operation_type}`, amount: Number(op.amount),
      recipientName: op.target_name || op.target_email, phone: op.destination_phone || undefined,
      channel: op.payout_provider === 'gosentepay' ? 'gosente' : (op.payout_provider || 'wallet'),
      releasedBy: s?.session?.user?.email || 'Finance', requestId: op.id,
      approvals: [{ label: 'Created by', by: op.initiated_by_name }, { label: 'Admin approval', by: op.approved_by_name, at: op.approved_at }],
    });
    load();
  };
  const releaseIw = async (w: any) => {
    setBusy(w.id);
    const { data, error, timedOut } = await waitForFunds(
      () => supabase.functions.invoke('dispatch-gosente-instant', { body: { instant_withdrawal_id: w.id } }),
      (sec) => setIwWait((x) => ({ ...x, [w.id]: sec })),
    );
    setIwWait((x) => { const n = { ...x }; delete n[w.id]; return n; });
    setBusy(null);
    if (timedOut) { toast.error('Not funded after 2 minutes — marked as failed. Fund GosentePay and tap Try again.'); load(); return; }
    if (error || !data?.ok) { toast.error(data?.error || error?.message || 'Payout failed — still waiting, you can retry'); load(); return; }
    const { data: s } = await supabase.auth.getSession();
    setReceipt({
      reference: data.ref || w.payout_ref, title: 'Instant withdrawal (GosentePay)', amount: Number(w.amount),
      recipientName: w.employee_name, phone: w.phone_number, channel: 'gosente',
      releasedBy: s?.session?.user?.email || 'Finance', requestId: w.id,
      approvals: [{ label: 'Admin approval', by: w.admin_approved_by, at: w.admin_approved_at }],
    });
    load();
  };
  const payCashIw = async (w: any) => {
    const voucher = window.prompt(`Pay ${w.employee_name} UGX ${Math.round(Number(w.amount)).toLocaleString()} in cash.\nEnter the cash voucher number (optional), then OK once the cash is handed over:`, '');
    if (voucher === null) return;
    setBusy(w.id);
    const { data, error } = await supabase.functions.invoke('dispatch-gosente-instant', { body: { instant_withdrawal_id: w.id, action: 'pay_cash', reason: voucher } });
    setBusy(null);
    if (error || !data?.ok) { toast.error(data?.error || error?.message || 'Cash payment failed'); return; }
    const { data: s } = await supabase.auth.getSession();
    setReceipt({
      reference: data.ref, title: 'Instant withdrawal (Cash)', amount: Number(w.amount),
      recipientName: w.employee_name, phone: w.phone_number, channel: 'cash',
      releasedBy: s?.session?.user?.email || 'Finance', requestId: w.id,
      approvals: [{ label: 'Admin approval', by: w.admin_approved_by, at: w.admin_approved_at }],
    } as any);
    load();
  };
  const sendBackIw = async (w: any) => {
    setBusy(w.id);
    const { data, error } = await supabase.functions.invoke('dispatch-gosente-instant', { body: { instant_withdrawal_id: w.id, action: 'send_back' } });
    setBusy(null);
    if (error || !data?.ok) { toast.error(data?.error || error?.message || 'Failed'); return; }
    toast.success('Sent back to admin'); load();
  };
  const reject = async (id: string) => {
    if (!reason.trim()) { toast.error('Give a reason'); return; }
    setBusy(id);
    const { data, error } = await supabase.functions.invoke('admin-wallet-operation', { body: { action: 'reject', operation_id: id, rejected_reason: reason } });
    setBusy(null);
    if (error || !data?.ok) { toast.error(data?.error || error?.message || 'Reject failed'); return; }
    toast.success('Rejected'); setRejecting(null); setReason(''); load();
  };

  const waiting = ops.filter(o => o.status === 'awaiting_finance');
  const done = ops.filter(o => o.status !== 'awaiting_finance').slice(0, 15);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2"><Landmark className="h-5 w-5 text-primary" /> Account balances</CardTitle>
            <CardDescription>Live money available with payment providers and in company accounts</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => load()} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></Button>
        </CardHeader>
        <CardContent>
          {!ov ? <p className="text-sm text-muted-foreground">{loading ? 'Loading…' : 'Balances unavailable for your account.'}</p> : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 border rounded-lg"><p className="text-xs text-muted-foreground">Yo Payments</p><p className="text-xl font-bold">{fmt(ov.yo_balance)}</p>
                  {ov.yo_synced_at && <p className="text-xs text-muted-foreground">Updated {new Date(ov.yo_synced_at).toLocaleString()}</p>}</div>
                <div className="p-3 border rounded-lg"><p className="text-xs text-muted-foreground">GosentePay</p><p className="text-xl font-bold">{fmt(ov.gosente_balance)}</p></div>
                <div className="p-3 border rounded-lg"><p className="text-xs text-muted-foreground">Total with providers</p><p className="text-xl font-bold">{fmt(ov.actual_float)}</p>
                  <p className={`text-xs ${Number(ov.drift) < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>Difference vs accounts: {fmt(ov.drift)}</p></div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {(ov.accounts || []).map((a: any) => (
                  <div key={a.code} className="p-2 border rounded-md">
                    <p className="text-xs text-muted-foreground truncate">{a.name}</p>
                    <p className={`font-semibold ${Number(a.balance) < Number(a.low_balance_threshold) ? 'text-destructive' : ''}`}>{fmt(a.balance)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Send className="h-5 w-5 text-primary" /> Instant withdrawals — awaiting Finance ({iws.length})</CardTitle>
          <CardDescription>Approved by admin. Finance releases by GosentePay or pays the employee in cash.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {iws.length === 0 && <p className="text-sm text-muted-foreground">Nothing waiting.</p>}
          {iws.map(w => (
            <div key={w.id} className="p-3 border rounded-lg space-y-2">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-medium">{w.employee_name} — {fmt(w.amount)}</p>
                  <p className="text-sm text-muted-foreground">GosentePay • {w.phone_number} • Requested {new Date(w.created_at).toLocaleString()} • Approved by {w.admin_approved_by || 'admin'}</p>
                  {w.last_error && <p className="text-xs text-destructive">Last attempt failed: {w.last_error}</p>}
                </div>
                <div className="flex gap-2 items-end">
                  <PartPayControl sourceType="withdrawal" sourceId={w.id} totalAmount={Number(w.amount)} payeeName={w.employee_name} onChanged={() => load()} />
                  <Button size="sm" disabled={busy === w.id} onClick={() => releaseIw(w)}>{iwWait[w.id] != null ? `Waiting for funds… ${iwWait[w.id]}s` : w.last_error ? 'Try again' : 'Release'}</Button>
                  <Button size="sm" variant="outline" disabled={busy === w.id} onClick={() => payCashIw(w)}>Pay cash</Button>
                  <Button size="sm" variant="outline" disabled={busy === w.id} onClick={() => sendBackIw(w)}>Send back</Button>
                  <Button size="sm" variant="outline" disabled={busy === w.id} onClick={() => setIwRejecting(iwRejecting === w.id ? null : w.id)}><XCircle className="h-4 w-4 mr-1" /> Reject</Button>
                </div>
              </div>
              {iwRejecting === w.id && (
                <div className="flex gap-2">
                  <Textarea value={iwReason} onChange={e => setIwReason(e.target.value)} placeholder="Reason — the money goes back to their wallet" className="min-h-[40px]" />
                  <Button size="sm" variant="destructive" onClick={() => rejectIw(w)} disabled={busy === w.id}>Confirm</Button>
                </div>
              )}
            </div>
          ))}
          {iwRecent.length > 0 && (
            <div className="pt-3 border-t space-y-1">
              <p className="text-sm font-medium">History</p>
              {(showAllIw ? iwRecent : iwRecent.slice(0, 3)).map(w => (
                <div key={w.id} className="flex flex-wrap gap-2 text-sm items-center">
                  <span className="text-xs text-muted-foreground">{new Date(w.created_at).toLocaleString()}</span>
                  <span className="flex-1 truncate">{w.employee_name} — {fmt(w.amount)}</span>
                  <span className="text-xs text-muted-foreground">
                    {w.admin_approved_by ? `Admin: ${w.admin_approved_by}` : ''}{w.finance_released_by ? ` • Finance: ${w.finance_released_by}` : ''}
                  </span>
                  <Badge variant={w.payout_status === 'success' ? 'default' : ['rejected', 'failed'].includes(w.payout_status) ? 'destructive' : 'secondary'}>
                    {w.payout_status === 'pending_approval' ? 'awaiting admin' : w.payout_status}
                  </Badge>
                </div>
              ))}
              {iwRecent.length > 3 && (
                <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setShowAllIw(v => !v)}>
                  {showAllIw ? 'Show less' : `Show more (${iwRecent.length - 3})`}
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Send className="h-5 w-5 text-primary" /> Admin wallet operations — awaiting Finance ({waiting.length})</CardTitle>
          <CardDescription>Approved by admin. Money moves only after Finance releases.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {waiting.length === 0 && <p className="text-sm text-muted-foreground">Nothing waiting.</p>}
          {waiting.map(op => (
            <div key={op.id} className="p-3 border rounded-lg space-y-2">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-medium capitalize">{op.operation_type} — {op.target_name || op.target_email}</p>
                  <p className="text-sm text-muted-foreground">{fmt(op.amount)}{op.payout_provider ? ` • ${op.payout_provider}` : ''}{op.destination_phone ? ` • ${op.destination_phone}` : ''}{op.destination_email ? ` → ${op.destination_email}` : ''}</p>
                  <p className="text-xs text-muted-foreground">Reason: {op.reason} • By {op.initiated_by_name} • Approved by {op.approved_by_name}</p>
                  {op.execution_error && <p className="text-xs text-destructive">Last error: {op.execution_error}</p>}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setRejecting(rejecting === op.id ? null : op.id)}><XCircle className="h-4 w-4 mr-1" /> Reject</Button>
                  <Button size="sm" onClick={() => release(op)} disabled={busy === op.id}><Send className="h-4 w-4 mr-1" /> {busy === op.id ? 'Processing…' : (() => {
                    if (op.operation_type !== 'withdraw') return 'Release';
                    const m = forms[op.id]?.method || op.payout_provider || 'cash';
                    return m === 'cash' ? 'Mark paid in cash' : m === 'bank' ? 'Send to admin for bank' : m === 'yo' ? 'Send via Yo' : 'Send via GosentePay';
                  })()}</Button>
                </div>
              </div>
              {op.operation_type === 'withdraw' && (() => {
                const f = forms[op.id] || {};
                const m = f.method || op.payout_provider || 'cash';
                return (
                  <div className="space-y-2 rounded-md bg-muted/40 p-2">
                    <p className="text-xs font-medium">How should Finance pay this?</p>
                    <div className="flex flex-wrap gap-1">
                      {[['cash', 'Cash'], ['gosentepay', 'GosentePay'], ['yo', 'Yo Payments'], ['bank', 'Bank']].map(([v, l]) => (
                        <Button key={v} type="button" size="sm" variant={m === v ? 'default' : 'outline'} onClick={() => setForm(op.id, { method: v })}>{l}</Button>
                      ))}
                    </div>
                    {(m === 'gosentepay' || m === 'yo') && (
                      <Input placeholder="Mobile money number" value={f.phone ?? op.destination_phone ?? ''} onChange={(e) => setForm(op.id, { phone: e.target.value })} />
                    )}
                    {m === 'bank' && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input placeholder="Bank name" value={f.bank_name || ''} onChange={(e) => setForm(op.id, { bank_name: e.target.value })} />
                        <Input placeholder="Branch (optional)" value={f.branch || ''} onChange={(e) => setForm(op.id, { branch: e.target.value })} />
                        <Input placeholder="Account number" value={f.account_number || ''} onChange={(e) => setForm(op.id, { account_number: e.target.value })} />
                        <Input placeholder="Account name" value={f.account_name || ''} onChange={(e) => setForm(op.id, { account_name: e.target.value })} />
                      </div>
                    )}
                    <PartPayControl sourceType="wallet_op" sourceId={op.id} totalAmount={Number(op.amount)} payeeName={op.target_name || op.target_email} onChanged={() => load()} />
                    <p className="text-xs text-muted-foreground">
                      {m === 'cash' ? 'Hand over the cash first — this completes the withdrawal.' : m === 'bank' ? 'Goes to admin Bank Withdrawals to pay into the account.' : 'Money is sent straight away to this number.'}
                    </p>
                  </div>
                );
              })()}
              {rejecting === op.id && (
                <div className="flex gap-2">
                  <Textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason for rejecting" className="min-h-[40px]" />
                  <Button size="sm" variant="destructive" onClick={() => reject(op.id)} disabled={busy === op.id}>Confirm</Button>
                </div>
              )}
            </div>
          ))}
          {done.length > 0 && (
            <div className="pt-3 border-t space-y-1">
              <p className="text-sm font-medium">Recent</p>
              {(showAllOps ? done : done.slice(0, 3)).map(op => (
                <div key={op.id} className="flex flex-wrap gap-2 text-sm items-center">
                  <span className="capitalize">{op.operation_type}</span>
                  <span className="flex-1 truncate">{op.target_name || op.target_email} — {fmt(op.amount)}</span>
                  <span className="text-xs text-muted-foreground">{op.finance_released_by_name ? `Released by ${op.finance_released_by_name}` : op.approved_by_name ? `By ${op.approved_by_name}` : ''}</span>
                  <Badge variant={op.status === 'completed' ? 'default' : ['failed', 'uncertain'].includes(op.status) ? 'destructive' : 'secondary'}>{op.status === 'uncertain' ? 'needs review — do not retry' : op.status}</Badge>
                </div>
              ))}
              {done.length > 3 && (
                <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setShowAllOps(v => !v)}>
                  {showAllOps ? 'Show less' : `Show more (${done.length - 3})`}
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
      <ReleaseReceiptDialog data={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
};

export default FinanceWalletOpsAndBalances;
