import { useCallback, useEffect, useState } from "react";
import { invokeFinanceFunction } from "@/lib/invokeFinanceFunction";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertTriangle, CheckCircle2, RefreshCw, Undo2 } from "lucide-react";

type Item = {
  id: string; name: string; amount: number; charge: number; provider: string; reference: string;
  attempted_at: string | null; saved_reason: string | null; state: string; can_return: boolean; note: string;
};

const ugx = (n: number) => `UGX ${Math.round(Number(n || 0)).toLocaleString("en-US")}`;
const paidBy = (p: string) => (p === "cash" ? "Cash" : p === "bank" ? "Bank" : "Mobile money");

/** Failed withdrawals still holding a person's money, which an administrator can return before the midnight check. */
export default function FailedWithdrawalsPanel() {
  const { toast } = useToast();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [chosen, setChosen] = useState<Item | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await invokeFinanceFunction("treasury-monitor", { body: { failed_withdrawals: "list" } });
    setLoading(false);
    if (res.error || res.data?.ok !== true) { setError(res.data?.error || "The list could not be loaded. Try again."); return; }
    setError(null);
    setItems(res.data.items as Item[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const confirm = async () => {
    if (!chosen) return;
    setSaving(true);
    const res = await invokeFinanceFunction("treasury-monitor", { body: { failed_withdrawals: "return", request_id: chosen.id } });
    setSaving(false);
    if (res.error || res.data?.ok !== true) {
      toast({ title: "Not returned", description: res.data?.error || "Nothing was changed. Try again.", variant: "destructive" });
      return;
    }
    toast({ title: res.data.already_returned ? "Already returned" : "Returned to the wallet", description: res.data.already_returned ? `${chosen.name}'s money was already back in the wallet.` : `${ugx(res.data.restored)} is back in ${chosen.name}'s wallet. No payment was sent.` });
    setChosen(null);
    await load();
  };

  return <section className="border rounded-md" aria-label="Failed withdrawals to fix">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-start border-b p-4">
      <div className="min-w-0">
        <h2 className="text-lg font-semibold flex items-center gap-2"><Undo2 className="h-5 w-5 text-primary shrink-0" />Failed withdrawals to fix</h2>
        <p className="text-sm text-muted-foreground mt-1">Withdrawals that failed but still hold the person's money. Once the payment company confirms a payment failed, return it here now or leave it for the midnight check. Nothing here sends a payment.</p>
      </div>
      <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />Check again</Button>
    </div>
    {error && <p className="p-4 text-sm text-destructive flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" />{error}</p>}
    {!error && items === null && <div className="p-4"><Skeleton className="h-20" /></div>}
    {!error && items?.length === 0 && <p className="p-4 text-sm text-muted-foreground flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary shrink-0" />No failed withdrawal is holding anyone's money.</p>}
    {!error && !!items?.length && <ul className="divide-y">
      {items.map((w) => <li key={w.id} className="p-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0 space-y-1">
          <p className="font-medium truncate">{w.name} · <span className="tabular-nums">{ugx(w.amount)}</span>{w.charge > 0 && <span className="text-muted-foreground font-normal"> + {ugx(w.charge)} charge</span>}</p>
          <p className="text-xs text-muted-foreground break-words">{paidBy(w.provider)}{w.attempted_at ? ` · ${new Date(w.attempted_at).toLocaleString("en-GB", { timeZone: "Africa/Kampala" })}` : ""}{w.reference ? ` · ${w.reference}` : ""}</p>
          <p className="text-sm flex items-start gap-2"><Badge variant={w.can_return ? "default" : "destructive"} className="shrink-0">{w.can_return ? "Confirmed not paid" : "Not confirmed"}</Badge><span className="min-w-0">{w.note}</span></p>
          {w.saved_reason && <p className="text-xs text-muted-foreground break-words">Saved failure reason: {w.saved_reason}</p>}
        </div>
        <Button className="shrink-0" disabled={!w.can_return} onClick={() => setChosen(w)}><Undo2 className="mr-2 h-4 w-4" />Return to wallet</Button>
      </li>)}
    </ul>}

    <Dialog open={!!chosen} onOpenChange={(open) => { if (!open && !saving) setChosen(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Return {chosen ? ugx(chosen.amount + chosen.charge) : ""} to {chosen?.name}?</DialogTitle>
          <DialogDescription>{chosen?.note}. The withdrawal amount and its charge go back to the wallet once. No payment is sent, and your name is recorded.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setChosen(null)} disabled={saving}>Cancel</Button>
          <Button onClick={() => void confirm()} disabled={saving}>{saving ? "Checking…" : "Return to wallet"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}
