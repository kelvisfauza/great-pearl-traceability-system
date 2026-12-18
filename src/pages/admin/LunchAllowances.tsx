import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useNavigate } from "@/lib/router-compat";

type Emp = { id: string; name: string; email: string; phone: string | null; department: string | null };
type Batch = any;
type Item = any;

const fmt = (n: number) => `UGX ${Number(n || 0).toLocaleString()}`;
const FEE = 1600;
const kampalaToday = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);

const STATUS: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending_admin: { label: "Waiting for Admin", variant: "outline" },
  pending_finance: { label: "Waiting for Finance", variant: "secondary" },
  releasing: { label: "Sending", variant: "secondary" },
  completed: { label: "Sent", variant: "default" },
  partial: { label: "Partly sent", variant: "destructive" },
  failed: { label: "Failed", variant: "destructive" },
  rejected: { label: "Rejected", variant: "outline" },
};

const errText = async (error: any) => {
  try { if (error?.context?.text) return await error.context.text(); } catch { /* ignore */ }
  return error?.message || "Something went wrong";
};

export default function LunchAllowances({ financeOnly = false }: { financeOnly?: boolean }) {
  const { employee, isAdmin } = useAuth();
  const admin = isAdmin();
  const [emps, setEmps] = useState<Emp[]>([]);
  const [picked, setPicked] = useState<Record<string, string>>({}); // id -> phone
  const [amount, setAmount] = useState(3000);
  const [date, setDate] = useState(kampalaToday());
  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [items, setItems] = useState<Record<string, Item[]>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    let query = (supabase as any).from("lunch_allowance_batches").select("*").order("created_at", { ascending: false });
    if (financeOnly) query = query.in("status", ["pending_finance", "releasing"]);
    else query = query.limit(50);
    const { data, error } = await query;
    if (error) { setLoadError(error.message); return; }
    setLoadError(null);
    setBatches(data || []);
    const ids = (data || []).map((b: Batch) => b.id);
    if (ids.length) {
      const { data: its, error: itemError } = await (supabase as any).from("lunch_allowance_items").select("*").in("batch_id", ids).order("employee_name");
      if (itemError) { setLoadError(itemError.message); setItems({}); return; }
      const g: Record<string, Item[]> = {};
      (its || []).forEach((i: Item) => { (g[i.batch_id] ||= []).push(i); });
      setItems(g);
    } else setItems({});
  }, [financeOnly]);

  useEffect(() => {
    load();
    if (admin && !financeOnly) {
      supabase.from("employees").select("id,name,email,phone,department").eq("status", "Active").or("disabled.is.null,disabled.eq.false").order("name")
        .then(({ data }) => setEmps((data as Emp[]) || []));
    }
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, [admin, financeOnly, load]);

  const shown = useMemo(() => emps.filter(e => `${e.name} ${e.department ?? ""}`.toLowerCase().includes(search.toLowerCase())), [emps, search]);
  const count = Object.keys(picked).length;

  const toggle = (e: Emp, on: boolean) => setPicked(p => { const n = { ...p }; if (on) n[e.id] = e.phone || ""; else delete n[e.id]; return n; });

  const create = async () => {
    setBusy("create");
    const { data, error } = await (supabase as any).rpc("create_lunch_allowance_batch", {
      p_date: date, p_amount: amount, p_notes: notes,
      p_items: Object.entries(picked).map(([employee_id, phone]) => ({ employee_id, phone })),
    });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success(`Lunch list approved for ${data?.count} people — waiting for Finance`);
    setPicked({}); setNotes(""); load();
  return undefined;
};

  const decide = async (b: Batch, decision: "approve" | "reject") => {
    let reason: string | null = null;
    if (decision === "reject") { reason = window.prompt("Reason for rejecting this list?"); if (!reason) return; }
    setBusy(b.id);
    const { error } = await (supabase as any).rpc("decide_lunch_allowance_batch", { p_batch_id: b.id, p_decision: decision, p_reason: reason });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success(decision === "approve" ? "Approved — now waiting for Finance" : "List rejected");
    load();
  return undefined;
};

  const [modeFor, setModeFor] = useState<Batch | null>(null);
  const [mode, setMode] = useState<"phone" | "wallet">("phone");
  const release = async (b: Batch) => { setMode("phone"); setModeFor(b); };
  const doRelease = async () => {
    const b = modeFor; if (!b) return;
    setModeFor(null);
    setBusy(b.id);
    const { data, error } = await supabase.functions.invoke("lunch-allowance-release", { body: { batch_id: b.id, payment_mode: mode } });
    setBusy(null);
    if (error) return toast.error(await errText(error));
    if (!data?.ok) return toast.error(data?.error || "Release failed");
    toast.success(`Sent to ${data.sent}${data.failed ? `, ${data.failed} failed` : ""}`);
    load(); setOpen(b.id);
  return undefined;
};

  const navigate = useNavigate();
  const me = (employee?.email || "").toLowerCase();

  const mn = modeFor ? (items[modeFor.id] || []).length : 0;
  const modeDialog = (
    <Dialog open={!!modeFor} onOpenChange={(o) => !o && setModeFor(null)}>
      <DialogContent
        className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto bg-card text-card-foreground opacity-100 data-[state=open]:animate-none data-[state=closed]:animate-none sm:max-w-md"
        style={{ animation: "none", transform: "translate(-50%, -50%)" }}
        aria-describedby="lunch-payment-mode-description"
      >
        <DialogHeader>
          <DialogTitle>Choose payment method</DialogTitle>
          <DialogDescription id="lunch-payment-mode-description">Select where Finance should send this lunch allowance.</DialogDescription>
        </DialogHeader>
        <RadioGroup value={mode} onValueChange={(v) => setMode(v as "phone" | "wallet")} className="space-y-3" aria-label="Lunch allowance payment method">
          <label htmlFor="lunch-payment-phone" className="flex gap-3 items-start rounded-md border bg-background p-4 cursor-pointer has-[button[data-state=checked]]:border-primary has-[button[data-state=checked]]:bg-primary/5">
            <RadioGroupItem id="lunch-payment-phone" value="phone" className="mt-1" />
            <div><div className="font-medium">Send to phone (GosentePay)</div><div className="text-xs text-muted-foreground">Company pays about {fmt(mn * FEE)} in fees.</div></div>
          </label>
          <label htmlFor="lunch-payment-wallet" className="flex gap-3 items-start rounded-md border bg-background p-4 cursor-pointer has-[button[data-state=checked]]:border-primary has-[button[data-state=checked]]:bg-primary/5">
            <RadioGroupItem id="lunch-payment-wallet" value="wallet" className="mt-1" />
            <div><div className="font-medium">Credit staff wallets</div><div className="text-xs text-muted-foreground">No fee now. Staff pay the normal withdrawal charge when they withdraw.</div></div>
          </label>
        </RadioGroup>
        <div className="text-sm font-medium">{mn} people · {fmt(mn * Number(modeFor?.amount_per_person || 0))} from Operations</div>
        <DialogFooter><Button variant="outline" onClick={() => setModeFor(null)}>Cancel</Button><Button onClick={doRelease}>Release</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return (
    <div className={financeOnly ? "space-y-4" : "container mx-auto p-4 space-y-4"}>
      {modeDialog}
      {!financeOnly && <div className="flex items-start gap-3">
        <Button variant="ghost" size="icon" aria-label="Go back" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
        <h1 className="text-2xl font-bold">Lunch Allowances</h1>
        <p className="text-sm text-muted-foreground">Admin submission counts as approval; a separate Finance person releases. Lunch money passes through each wallet and immediately goes to the allocated phone via GosentePay.</p>
        </div>
      </div>}

      {admin && !financeOnly && (
        <Card>
          <CardHeader><CardTitle>New lunch list</CardTitle><CardDescription>Tick who should receive lunch money.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div><Label htmlFor="la-date">Lunch date</Label><Input id="la-date" type="date" value={date} onChange={e => setDate(e.target.value)} /></div>
              <div><Label htmlFor="la-amount">Amount per person (UGX)</Label><Input id="la-amount" type="number" min={500} value={amount} onChange={e => setAmount(Number(e.target.value))} /></div>
              <div><Label htmlFor="la-search">Find employee</Label><Input id="la-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or department" /></div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setPicked(Object.fromEntries(shown.map(e => [e.id, e.phone || ""])))}>Tick all shown</Button>
              <Button variant="outline" size="sm" onClick={() => setPicked({})}>Clear</Button>
            </div>
            <div className="max-h-80 overflow-auto border rounded-md divide-y">
              {shown.map(e => (
                <div key={e.id} className="flex flex-wrap items-center gap-3 p-2">
                  <Checkbox id={`la-${e.id}`} checked={e.id in picked} onCheckedChange={v => toggle(e, !!v)} />
                  <label htmlFor={`la-${e.id}`} className="flex-1 min-w-[10rem] text-sm">{e.name} <span className="text-muted-foreground">· {e.department || "—"}</span></label>
                  {e.id in picked && (
                    <Input aria-label={`Phone for ${e.name}`} className="w-40 h-8" value={picked[e.id]} onChange={ev => setPicked(p => ({ ...p, [e.id]: ev.target.value }))} placeholder="Phone number" />
                  )}
                </div>
              ))}
            </div>
            <Textarea placeholder="Note (optional)" value={notes} onChange={e => setNotes(e.target.value)} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm"><b>{count}</b> people · {fmt(count * amount)} to staff · about {fmt(count * FEE)} in GosentePay fees (paid by the company)</div>
              <Button disabled={!count || busy === "create"} onClick={create}>Approve & send to Finance</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>{financeOnly ? "Lunch Allowances — Finance release" : "Lunch lists"}</CardTitle>
          <Button variant="ghost" size="icon" aria-label="Refresh lunch lists" onClick={() => load()}><RefreshCw className="h-4 w-4" /></Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {loadError && <p className="text-sm text-destructive">Couldn't load lunch lists: {loadError}</p>}
          {!loadError && batches.length === 0 && <p className="text-sm text-muted-foreground">{financeOnly ? "No approved lunch lists awaiting Finance." : "No lunch lists yet."}</p>}
          {batches.map(b => {
            const its = items[b.id] || [];
            const st = STATUS[b.status] || { label: b.status, variant: "outline" as const };
            const own = (b.created_by_email || "").toLowerCase() === me;
            return (
              <div key={b.id} className="border rounded-md p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  <Button variant="ghost" className="h-auto text-left whitespace-normal block min-w-0 max-w-full" onClick={() => setOpen(open === b.id ? null : b.id)}>
                    <div className="font-medium">{b.allowance_date} · {its.length} people · {fmt(its.length * b.amount_per_person)}</div>
                    <div className="text-xs text-muted-foreground">By {b.created_by_name || b.created_by_email}{b.admin_approved_by ? ` · approved by ${b.admin_approved_by}` : ""}{b.finance_released_by ? ` · released by ${b.finance_released_by}` : ""}{b.rejection_reason ? ` · rejected: ${b.rejection_reason}` : ""}</div>
                  </Button>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={st.variant}>{st.label}</Badge>
                    {b.status === "pending_admin" && admin && !own && <Button size="sm" disabled={busy === b.id} onClick={() => decide(b, "approve")}>Approve</Button>}
                    {b.status === "pending_admin" && own && <span className="text-xs text-muted-foreground">Another Admin must approve</span>}
                    {b.status === "pending_finance" && !own && (b.admin_approved_by || "").toLowerCase() !== me && <Button size="sm" disabled={busy === b.id || !!loadError || !its.length} onClick={() => release(b)}>Release</Button>}
                    {b.status === "pending_finance" && (own || (b.admin_approved_by || "").toLowerCase() === me) && <span className="text-xs text-muted-foreground">A separate Finance person must release</span>}
                    {["pending_admin", "pending_finance"].includes(b.status) && <Button size="sm" variant="outline" disabled={busy === b.id} onClick={() => decide(b, "reject")}>Reject</Button>}
                  </div>
                </div>
                {open === b.id && (
                  <div className="divide-y text-sm">
                    {its.map(i => (
                      <div key={i.id} className="flex flex-wrap justify-between gap-2 py-1">
                        <span>{i.employee_name} · {i.phone}</span>
                        <span className="flex items-center gap-2">{fmt(i.amount)}
                          <Badge variant={i.status === "sent" ? "default" : i.status === "pending" ? "outline" : "destructive"}>{i.status === "uncertain" ? "Check with GosentePay" : i.status}</Badge>
                          {i.error && <span className="text-xs text-destructive max-w-xs truncate" title={i.error}>{i.error}</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
