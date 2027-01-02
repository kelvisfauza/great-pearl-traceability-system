import { invokeFinanceFunction } from '@/lib/invokeFinanceFunction';
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import TreasuryDifferencePanel from "@/components/admin/TreasuryDifferencePanel";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Landmark, Users, HandCoins, PiggyBank, TrendingUp, Gift, Truck, Percent,
  AlertTriangle, ArrowLeftRight, Plus, History, CheckCircle2, Settings2, RefreshCw, Printer,
} from "lucide-react";

interface Account {
  code: string;
  name: string;
  description: string | null;
  kind: "fund" | "liability" | "income" | "receivable" | "holding";
  balance: number;
  low_balance_threshold: number;
  allow_negative: boolean;
  updated_at: string;
}
interface Alert {
  id: string;
  account_code: string | null;
  alert_type: string;
  amount_required: number | null;
  balance_at_alert: number | null;
  message: string;
  created_at: string;
}
interface Entry {
  id: string;
  account_code: string;
  direction: "credit" | "debit";
  amount: number;
  balance_after: number;
  counter_account: string | null;
  reference: string | null;
  related_user_name: string | null;
  related_user_email: string | null;
  description: string | null;
  performed_by: string | null;
  created_at: string;
}
interface Overview {
  accounts: Account[];
  alerts: Alert[];
  expected_float: number;
  yo_balance: number;
  yo_synced_at: string | null;
  gosente_balance: number;
  bank_balance?: number;
  actual_float: number;
  drift: number;
  is_super_admin: boolean;
}

const fmt = (n: number | null | undefined) => `UGX ${Math.round(Number(n ?? 0)).toLocaleString()}`;

const ICONS: Record<string, any> = {
  general: Landmark, user_wallets: Users, loans_overdrafts: HandCoins, invest_earn: PiggyBank,
  profits: TrendingUp, loyalty_fund: Gift, operations: Truck, fees_income: Percent, cash_at_bank: Landmark,
};

export default function TreasuryAccountsPanel({ view = "accounts" }: { view?: "accounts" | "reconciliation" }) {
  const { toast } = useToast();
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fundOpen, setFundOpen] = useState(false);
  const [fundIsNew, setFundIsNew] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [thresholdOpen, setThresholdOpen] = useState(false);
  const [historyCode, setHistoryCode] = useState<string | null>(null);
  const [history, setHistory] = useState<Entry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [target, setTarget] = useState("general");
  const [fromAcc, setFromAcc] = useState("profits");
  const [toAcc, setToAcc] = useState("general");
  const [channel, setChannel] = useState("yo_payments");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [bankFee, setBankFee] = useState("");
  const [threshold, setThreshold] = useState("");
  const [busy, setBusy] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [bankDir, setBankDir] = useState<"deposit" | "withdraw">("withdraw");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: res, error: err } = await (supabase as any).rpc("get_treasury_accounts_overview");
      if (err) throw err;
      if (!res?.ok) throw new Error(res?.error || "Could not load treasury accounts");
      setData(res as Overview);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Live balances: silently re-read the overview every second (no loading flicker),
  // and ask Yo Payments for a fresh real balance once a minute.
  const [lastTick, setLastTick] = useState<Date>(new Date());
  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    const tick = async () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const { data: res } = await (supabase as any).rpc("get_treasury_accounts_overview");
        if (!cancelled && res?.ok) {
          setData(res as Overview);
          setLastTick(new Date());
        }
      } catch { /* keep last values */ }
      inFlight = false;
    };
    const fast = setInterval(tick, 1000);
    const yoSync = setInterval(() => {
      if (!document.hidden) invokeFinanceFunction("sync-yo-balance").catch(() => {});
    }, 60_000);
    return () => { cancelled = true; clearInterval(fast); clearInterval(yoSync); };
  }, []);

  const accounts = data?.accounts ?? [];
  const fundable = useMemo(() => accounts.filter((a) => a.code !== "user_wallets" && a.kind !== "holding"), [accounts]);
  const byCode = useMemo(() => Object.fromEntries(accounts.map((a) => [a.code, a])), [accounts]);

  const openHistory = async (code: string) => {
    setHistoryCode(code);
    setHistoryLoading(true);
    setHistory([]);
    setHistoryError(null);
    try {
      const { data: rows, error: readError } = await (supabase as any)
        .from("treasury_account_entries")
        .select("*")
        .eq("account_code", code)
        .order("created_at", { ascending: false })
        .limit(100);
      if (readError) throw readError;
      setHistory((rows as Entry[]) || []);
    } catch (e: any) {
      setHistoryError(e.message || "Could not load account movements");
    } finally {
      setHistoryLoading(false);
    }
  };

  const printHistory = () => {
    if (!historyCode) return;
    const acc = byCode[historyCode];
    const esc = (s: any) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] as string));
    const rows = history.map((e) => `<tr>
      <td>${new Date(e.created_at).toLocaleString()}</td>
      <td>${esc(e.description || "—")}</td>
      <td class="mono">${esc(e.reference || "—")}</td>
      <td>${esc(e.related_user_name || e.related_user_email || "system")}</td>
      <td>${esc(e.counter_account ? (byCode[e.counter_account]?.name || e.counter_account) : "—")}</td>
      <td>${esc(e.performed_by || "system")}</td>
      <td class="r ${e.direction === "credit" ? "cr" : "dr"}">${e.direction === "credit" ? "+" : "−"}${Math.round(Number(e.amount)).toLocaleString()}</td>
      <td class="r">${Math.round(Number(e.balance_after)).toLocaleString()}</td>
    </tr>`).join("");
    const w = window.open("", "_blank", "width=1200,height=800");
    if (!w) return;
    w.document.write(`<!doctype html><html><head><title>${esc(acc?.name)} — movements</title><style>
      body{font-family:Arial,sans-serif;font-size:11px;color:#111;margin:18px}
      h1{font-size:16px;margin:0} .sub{color:#555;margin:4px 0 12px}
      table{width:100%;border-collapse:collapse} th,td{border:1px solid #ccc;padding:4px 6px;text-align:left;vertical-align:top;word-break:break-word}
      th{background:#f1f1f1} .r{text-align:right;white-space:nowrap} .mono{font-family:monospace;font-size:10px} .cr{color:#15803d} .dr{color:#b91c1c}
      @page{size:A4 landscape;margin:12mm}
    </style></head><body onload="window.print()">
      <h1>Great Agro Coffee — ${esc(acc?.name)} — last ${history.length} movements</h1>
      <div class="sub">Current balance: UGX ${Math.round(Number(acc?.balance ?? 0)).toLocaleString()} · Printed ${new Date().toLocaleString()}</div>
      <table><thead><tr><th>Date</th><th>Details</th><th>Reference</th><th>Who</th><th>With</th><th>Done by</th><th class="r">Amount</th><th class="r">Balance after</th></tr></thead>
      <tbody>${rows}</tbody></table>
    </body></html>`);
    w.document.close();
  };

  const runRpc = async (fn: string, args: Record<string, any>, success: string) => {
    setBusy(true);
    try {
      const { data: res, error: err } = await (supabase as any).rpc(fn, args);
      if (err) throw err;
      if (res && res.ok === false) throw new Error(res.error);
      toast({ title: success });
      setFundOpen(false); setFundIsNew(false); setMoveOpen(false); setThresholdOpen(false); setBankOpen(false);
      setAmount(""); setNote(""); setThreshold(""); setBankFee("");
      await load();
    } catch (e: any) {
      toast({ title: "Not done", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const resolveAlert = async (id: string) => {
    await (supabase as any).from("treasury_alerts").update({ resolved_at: new Date().toISOString() }).eq("id", id);
    load();
  };

  const amt = parseFloat(amount);
  const driftAbs = Math.abs(Number(data?.drift ?? 0));
  const driftBad = driftAbs >= 50000;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2"><Landmark className="h-5 w-5 text-primary" /> {view === "accounts" ? "Account ledger" : "Provider reconciliation"}</h2>

        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}><RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />Refresh</Button>
          {view === "accounts" && data?.is_super_admin && (
            <>
              <Button size="sm" onClick={() => setFundOpen(true)}><Plus className="h-4 w-4 mr-1" />Fund account</Button>
              <Button size="sm" variant="outline" onClick={() => setMoveOpen(true)}><ArrowLeftRight className="h-4 w-4 mr-1" />Move between accounts</Button>
              <Button size="sm" variant="outline" onClick={() => { setBankDir("withdraw"); setBankOpen(true); }}><Landmark className="h-4 w-4 mr-1" />Bank deposit / withdrawal</Button>
            </>
          )}
        </div>
      </div>

      {error && (
        <Card className="border-destructive bg-destructive/5"><CardContent className="p-3 text-sm text-destructive">{error}</CardContent></Card>
      )}

      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x border-y py-4">
          {(view === "accounts" ? [
            ["Allocated account total", data.expected_float],
            ["Employee wallet liability", byCode["user_wallets"]?.balance],
            ["Operations / Procurement", byCode["operations"]?.balance],
            ["Loans & Overdrafts fund", byCode["loans_overdrafts"]?.balance],
          ] : [
            ["Recorded Yo float", data.yo_balance],
            ["Recorded GosentePay float", data.gosente_balance],
            ["Cash at Bank", data.bank_balance ?? 0],
            ["Account total", data.expected_float],
            ["Provider − account difference", data.drift],
          ]).map(([label, value]) => <div key={String(label)} className="px-4 py-3 min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-semibold tabular-nums mt-2 break-words">{value == null ? "—" : fmt(Number(value))}</p></div>)}
        </div>
      )}
      {view === "reconciliation" && data && <div className="border-b pb-4 space-y-3">
        <div className="flex flex-wrap gap-3 justify-between items-center">
          <div className="text-sm text-muted-foreground">Yo last checked: {data.yo_synced_at ? new Date(data.yo_synced_at).toLocaleString("en-GB", { timeZone: "Africa/Kampala" }) : "Not checked"} · Account data read: {lastTick.toLocaleTimeString("en-GB", { timeZone: "Africa/Kampala" })}</div>
          <Button variant="outline" onClick={async () => {
            const result = await invokeFinanceFunction("sync-yo-balance");
            if (result.error || result.data?.ok === false) toast({ title: "Sync failed", description: result.error?.message || result.data?.error, variant: "destructive" });
            else { toast({ title: "Yo balance checked" }); await load(); }
          }}><RefreshCw className="mr-2 h-4 w-4" />Check Yo balance</Button>
        </div>
        <p className={driftBad ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{driftBad ? "Difference requires review" : "Difference within existing alert tolerance"} · {fmt(driftAbs)}</p>
        <TreasuryDifferencePanel onChanged={load} />
      </div>}

      {/* Alerts */}
      {data && data.alerts.length > 0 && (
        <Card className="border-destructive/60">
          <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2 text-destructive"><AlertTriangle className="h-4 w-4" /> Open alerts ({data.alerts.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {data.alerts.map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-3 text-sm border-b last:border-0 pb-2">
                <div>
                  <Badge variant="destructive" className="mr-2 uppercase text-[10px]">{a.alert_type.replace("_", " ")}</Badge>
                  <span>{a.message}</span>
                  <div className="text-[11px] text-muted-foreground">{new Date(a.created_at).toLocaleString()}</div>
                </div>
                <Button size="sm" variant="ghost" onClick={() => resolveAlert(a.id)}><CheckCircle2 className="h-4 w-4 mr-1" />Dismiss</Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {view === "accounts" && <div className="overflow-x-auto border rounded-md">
        <Table><TableHeader><TableRow><TableHead>Account</TableHead><TableHead>Type</TableHead><TableHead className="text-right">Balance · UGX</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>
          {loading && !data ? <TableRow><TableCell colSpan={5}><Skeleton className="h-32" /></TableCell></TableRow> : accounts.map(a => {
            const Icon = ICONS[a.code] || Landmark;
            const bal = Number(a.balance);
            const isFund = a.kind === "fund" || a.kind === "income";
            const empty = isFund && bal <= 0;
            const low = isFund && !empty && bal < Number(a.low_balance_threshold);
            return <TableRow key={a.code}>
              <TableCell className="min-w-[220px]"><div className="flex items-center gap-2 font-medium"><Icon className="h-4 w-4 text-primary shrink-0" />{a.name}</div><div className="text-xs text-muted-foreground mt-1 font-mono">{a.code}</div></TableCell>
              <TableCell className="capitalize text-sm">{a.kind}</TableCell>
              <TableCell className={`text-right font-mono font-semibold whitespace-nowrap ${bal < 0 ? "text-destructive" : ""}`}>{Number(a.balance).toLocaleString()}</TableCell>
              <TableCell><Badge variant={empty || low ? "destructive" : "secondary"}>{empty ? "Empty" : low ? "Low balance" : "Open"}</Badge></TableCell>
              <TableCell><div className="flex justify-end gap-1"><Button size="sm" variant="outline" onClick={() => openHistory(a.code)}><History className="h-3 w-3 mr-1" />Movements</Button>
                {data?.is_super_admin && a.kind === "holding" && <Button size="icon" variant="ghost" title="Bank deposit / withdrawal" aria-label="Bank deposit or withdrawal" onClick={() => { setBankDir("withdraw"); setBankOpen(true); }}><ArrowLeftRight className="h-4 w-4" /></Button>}
                {data?.is_super_admin && a.code !== "user_wallets" && a.kind !== "holding" && <><Button size="icon" variant="ghost" title={`Fund ${a.name}`} aria-label={`Fund ${a.name}`} onClick={() => { setTarget(a.code); setFundOpen(true); }}><Plus className="h-4 w-4" /></Button><Button size="icon" variant="ghost" title={`Alert level for ${a.name}`} aria-label={`Alert level for ${a.name}`} onClick={() => { setTarget(a.code); setThreshold(String(a.low_balance_threshold)); setThresholdOpen(true); }}><Settings2 className="h-4 w-4" /></Button></>}
              </div></TableCell>
            </TableRow>;
          })}
        </TableBody></Table>
      </div>}

      {/* Fund dialog */}
      <Dialog open={fundOpen} onOpenChange={(o) => { if (!busy) { setFundOpen(o); setFundIsNew(false); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Fund an account</DialogTitle>
            <DialogDescription>Only for new money that came in from outside (Yo Payments, GosentePay, cash or bank). It raises the total the system expects to hold.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-md border p-3 space-y-2">
              <p className="text-sm font-medium">Did new money really come in from outside?</p>
              <div className="flex gap-2 flex-wrap">
                <Button size="sm" variant={fundIsNew ? "default" : "outline"} onClick={() => setFundIsNew(true)}>Yes, new money</Button>
                <Button size="sm" variant="outline" onClick={() => { setFundOpen(false); setFundIsNew(false); setFromAcc(target === "profits" ? "general" : "profits"); setToAcc(target); setMoveOpen(true); }}>No, move between accounts</Button>
              </div>
            </div>
            <div><Label>Account</Label>
              <Select value={target} onValueChange={setTarget}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{fundable.map((a) => <SelectItem key={a.code} value={a.code}>{a.name} — {fmt(a.balance)}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Money comes from</Label>
              <Select value={channel} onValueChange={setChannel}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="yo_payments">Yo Payments float</SelectItem>
                  <SelectItem value="gosente">GosentePay</SelectItem>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank">Bank</SelectItem>
                </SelectContent></Select></div>
            <div><Label>Amount (UGX)</Label><Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 2000000" /></div>
            <div><Label>Note</Label><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. September salaries and bonuses budget" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFundOpen(false)} disabled={busy}>Cancel</Button>
            <Button disabled={busy || !fundIsNew || !amt || amt <= 0} onClick={() => runRpc("treasury_fund_account", { p_account: target, p_amount: amt, p_channel: channel, p_description: note.trim() || null }, `Funded ${byCode[target]?.name || target}`)}>
              {busy ? "Posting…" : "Fund account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Move dialog */}
      <Dialog open={moveOpen} onOpenChange={(o) => !busy && setMoveOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Move money between accounts</DialogTitle>
            <DialogDescription>For example: move Profits into the General account to pay bonuses, or top up the Loyalty fund from General.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>From</Label>
              <Select value={fromAcc} onValueChange={setFromAcc}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{fundable.map((a) => <SelectItem key={a.code} value={a.code}>{a.name} — {fmt(a.balance)}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>To</Label>
              <Select value={toAcc} onValueChange={setToAcc}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{fundable.filter((a) => a.code !== fromAcc).map((a) => <SelectItem key={a.code} value={a.code}>{a.name} — {fmt(a.balance)}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Amount (UGX)</Label><Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div><Label>Note</Label><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoveOpen(false)} disabled={busy}>Cancel</Button>
            <Button disabled={busy || !amt || amt <= 0 || fromAcc === toAcc} onClick={() => runRpc("treasury_move_funds", { p_from: fromAcc, p_to: toAcc, p_amount: amt, p_description: note.trim() || null }, "Money moved")}>
              {busy ? "Moving…" : "Move"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bank dialog */}
      <Dialog open={bankOpen} onOpenChange={(o) => !busy && setBankOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cash at Bank — {fmt(byCode["cash_at_bank"]?.balance)}</DialogTitle>
            <DialogDescription>Record money put into or taken out of the bank. A withdrawal reduces Cash at Bank.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>Type</Label>
              <Select value={bankDir} onValueChange={(v) => setBankDir(v as any)}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="withdraw">Bank withdrawal</SelectItem><SelectItem value="deposit">Bank deposit</SelectItem></SelectContent></Select></div>
            <div><Label>Amount (UGX)</Label><Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div><Label>Bank charge (UGX)</Label><Input type="number" min={0} value={bankFee} onChange={(e) => setBankFee(e.target.value)} placeholder="0" />
              <p className="mt-1 text-xs text-muted-foreground">Charges the bank took; also taken off Cash at Bank.</p></div>
            <div><Label>Note</Label><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Withdrawn to load Yo float" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBankOpen(false)} disabled={busy}>Cancel</Button>
            <Button disabled={busy || !amt || amt <= 0 || Number(bankFee || 0) < 0} onClick={() => runRpc("treasury_bank_movement", { p_direction: bankDir, p_amount: amt, p_description: note.trim() || null, p_fee: Number(bankFee || 0) }, bankDir === "withdraw" ? "Bank withdrawal recorded" : "Bank deposit recorded")}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Threshold dialog */}
      <Dialog open={thresholdOpen} onOpenChange={(o) => !busy && setThresholdOpen(o)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Alert level — {byCode[target]?.name}</DialogTitle>
            <DialogDescription>Super Admin is emailed and texted when the balance drops below this amount.</DialogDescription>
          </DialogHeader>
          <div><Label>Alert when below (UGX)</Label><Input type="number" min={0} value={threshold} onChange={(e) => setThreshold(e.target.value)} /></div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setThresholdOpen(false)} disabled={busy}>Cancel</Button>
            <Button disabled={busy} onClick={() => runRpc("treasury_set_threshold", { p_account: target, p_threshold: parseFloat(threshold) || 0 }, "Alert level saved")}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History dialog */}
      <Dialog open={!!historyCode} onOpenChange={(o) => !o && setHistoryCode(null)}>
        <DialogContent className="max-w-[96vw] w-[96vw] xl:max-w-[1400px] h-[92vh] flex flex-col p-4 sm:p-6">
          <DialogHeader className="flex-row items-center justify-between space-y-0 pr-8">
            <DialogTitle>{historyCode ? byCode[historyCode]?.name : ""} — last 100 movements</DialogTitle>
            <Button size="sm" variant="outline" onClick={printHistory} disabled={historyLoading || history.length === 0}>
              <Printer className="h-4 w-4 mr-1" /> Print
            </Button>
          </DialogHeader>
          {historyError && <div role="alert" className="text-sm text-destructive flex flex-wrap items-center gap-3">
            <span>{historyError}</span>
            <Button size="sm" variant="outline" onClick={() => historyCode && openHistory(historyCode)}><RefreshCw className="h-4 w-4 mr-1" />Retry</Button>
          </div>}
          {historyLoading ? <Skeleton className="h-40" /> : !historyError && (
            <div className="flex-1 min-h-0 overflow-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0 bg-background z-10">
                  <TableRow>
                    <TableHead className="whitespace-nowrap">Date</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead className="whitespace-nowrap">Reference</TableHead>
                    <TableHead className="whitespace-nowrap">Who</TableHead>
                    <TableHead className="whitespace-nowrap">With</TableHead>
                    <TableHead className="whitespace-nowrap">Done by</TableHead>
                    <TableHead className="text-right whitespace-nowrap">Amount</TableHead>
                    <TableHead className="text-right whitespace-nowrap">Balance after</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.length === 0 && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">No movements yet</TableCell></TableRow>}
                  {history.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="text-xs whitespace-nowrap align-top">{new Date(e.created_at).toLocaleString()}</TableCell>
                      <TableCell className="text-xs align-top whitespace-normal break-words min-w-[220px]">{e.description || "—"}</TableCell>
                      <TableCell className="text-xs align-top font-mono break-all min-w-[160px]">{e.reference || "—"}</TableCell>
                      <TableCell className="text-xs align-top whitespace-nowrap">{e.related_user_name || e.related_user_email || "system"}</TableCell>
                      <TableCell className="text-xs align-top whitespace-nowrap">{e.counter_account ? (byCode[e.counter_account]?.name || e.counter_account) : "—"}</TableCell>
                      <TableCell className="text-xs align-top whitespace-nowrap">{e.performed_by || "system"}</TableCell>
                      <TableCell className={`text-xs text-right font-mono align-top whitespace-nowrap ${e.direction === "credit" ? "text-primary" : "text-foreground"}`}>{e.direction === "credit" ? "+" : "−"}{Math.round(Number(e.amount)).toLocaleString()}</TableCell>
                      <TableCell className="text-xs text-right font-mono align-top whitespace-nowrap">{Math.round(Number(e.balance_after)).toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
