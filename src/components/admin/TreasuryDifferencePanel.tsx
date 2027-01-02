import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Banknote, Landmark, RefreshCw, Undo2 } from "lucide-react";

type CashPayout = { id: string; created_at: string; amount: number; reference: string | null; related_user_name: string | null; description: string | null };
type Funding = { reference: string; created_at: string; account_name: string; amount: number; channel: string; performed_by: string | null };
type Breakdown = { cash_payouts: CashPayout[]; fundings: Funding[]; can_fix: boolean };
type Pending =
  | { kind: "bank" | "office"; payout: CashPayout }
  | { kind: "undo"; funding: Funding };

const ugx = (n: number) => `UGX ${Math.round(Number(n || 0)).toLocaleString("en-US")}`;
const when = (s: string) => new Date(s).toLocaleString("en-GB", { timeZone: "Africa/Kampala", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const CHANNELS: Record<string, string> = { bank: "Bank", cash: "Cash", gosente: "GosentePay", yo_payments: "Yo Payments" };

/** Lists the usual causes of a treasury difference and lets the Super Admin correct each one. */
export default function TreasuryDifferencePanel({ onChanged }: { onChanged?: () => void }) {
  const { toast } = useToast();
  const [data, setData] = useState<Breakdown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: res, error: err } = await (supabase as any).rpc("treasury_difference_breakdown");
    setLoading(false);
    if (err || res?.ok !== true) { setError(res?.error || err?.message || "The list could not be loaded. Try again."); return; }
    setError(null);
    setData(res as Breakdown);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const confirm = async () => {
    if (!pending) return;
    setSaving(true);
    const call = pending.kind === "undo"
      ? (supabase as any).rpc("treasury_undo_funding", { p_reference: pending.funding.reference })
      : (supabase as any).rpc("treasury_set_cash_payout_source", { p_entry_id: pending.payout.id, p_source: pending.kind });
    const { data: res, error: err } = await call;
    setSaving(false);
    if (err || res?.ok !== true) {
      toast({ title: "Not done", description: res?.error || err?.message || "Try again.", variant: "destructive" });
      return;
    }
    toast({ title: pending.kind === "undo" ? "Funding entry undone" : pending.kind === "bank" ? "Taken off Cash at Bank" : "Recorded as office cash" });
    setPending(null);
    await load();
    onChanged?.();
  };

  const cash = data?.cash_payouts ?? [];
  const fundings = data?.fundings ?? [];

  return (
    <section className="border rounded-md p-4 space-y-4" data-testid="treasury-difference-panel">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h3 className="font-semibold">What makes up the difference</h3>
          <p className="text-sm text-muted-foreground">The usual causes, so they can be corrected here. Nothing on this list sends a payment.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}><RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />Refresh</Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!data && !error && <Skeleton className="h-20" />}

      {data && (
        <>
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Cash payouts with no cash source recorded ({cash.length})</h4>
            {cash.length === 0 ? <p className="text-sm text-muted-foreground">None. Every cash payout has its source recorded.</p> : cash.map((p) => (
              <div key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-center border-b last:border-0 pb-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{p.related_user_name || "Cash payout"} · {ugx(p.amount)}</p>
                  <p className="text-xs text-muted-foreground truncate">{when(p.created_at)} · {p.description || p.reference || ""}</p>
                </div>
                {data.can_fix && (
                  <div className="flex gap-2 flex-wrap justify-end">
                    <Button size="sm" variant="outline" onClick={() => setPending({ kind: "bank", payout: p })}><Landmark className="h-4 w-4 mr-1" />From bank money</Button>
                    <Button size="sm" variant="ghost" onClick={() => setPending({ kind: "office", payout: p })}><Banknote className="h-4 w-4 mr-1" />From office cash</Button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <h4 className="text-sm font-medium">Funding entries in the last 120 days ({fundings.length})</h4>
            <p className="text-xs text-muted-foreground">Funding means new money came in from outside. If one of these was only a move between accounts, undo it.</p>
            {fundings.length === 0 ? <p className="text-sm text-muted-foreground">None.</p> : fundings.map((f) => (
              <div key={f.reference} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-center border-b last:border-0 pb-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{f.account_name} · {ugx(f.amount)}</p>
                  <p className="text-xs text-muted-foreground truncate">{when(f.created_at)} · from {CHANNELS[f.channel] || "outside"} · by {f.performed_by || "system"}</p>
                </div>
                {data.can_fix && <Button size="sm" variant="outline" onClick={() => setPending({ kind: "undo", funding: f })}><Undo2 className="h-4 w-4 mr-1" />Not new money</Button>}
              </div>
            ))}
          </div>
        </>
      )}

      <Dialog open={!!pending} onOpenChange={(o) => !saving && !o && setPending(null)}>
        <DialogContent className="sm:max-w-md">
          {pending && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {pending.kind === "undo" ? "Undo this funding entry?" : pending.kind === "bank" ? "Cash came from bank money?" : "Cash came from office cash?"}
                </DialogTitle>
                <DialogDescription>
                  {pending.kind === "undo"
                    ? `${ugx(pending.funding.amount)} will be taken back out of the system accounts with a correcting entry. The original entry stays in the history.`
                    : pending.kind === "bank"
                      ? `Cash at Bank will be reduced by ${ugx(pending.payout.amount)}, once.`
                      : `Nothing is reduced. ${ugx(pending.payout.amount)} is recorded as paid from office cash, and it will stay part of the difference.`}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setPending(null)} disabled={saving}>Cancel</Button>
                <Button onClick={confirm} disabled={saving}>{saving ? "Saving…" : "Confirm"}</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
