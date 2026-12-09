import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

type QueueItem = { item_kind: "release" | "sale"; item_id: string; ref: string | null; business_date: string; quality: string | null;
  buyer: string | null; kg: number; allocated_kg: number; remaining_kg: number; bucket: "needs_allocation" | "review" | "allocated" };

const errorText: Record<string, string> = {
  not_allowed: "You don't have permission to allocate.", invalid_kg: "Enter kilos above zero.",
  over_item: "More kilos than are left on this item.", over_contract: "More kilos than the contract has left.",
  spot_reason_required: "A spot sale needs a reason.", contract_unsigned: "This contract isn't marked signed.",
  quality_mismatch: "The grade doesn't match the contract.", outside_period: "The date is outside the contract period.",
  unknown_contract: "Contract not found.", sale_covered_by_release: "This sale is linked to a Store release; allocate the release.",
  item_not_found: "Record not found.", reason_required: "Give a reason.",
};
export const tradeError = (e?: string) => errorText[e ?? ""] ?? e ?? "Something went wrong.";
const fmt = (n: number) => Number(n ?? 0).toLocaleString();

export default function AllocationQueue() {
  const qc = useQueryClient();
  const [bucket, setBucket] = useState<"needs_allocation" | "review">("needs_allocation");
  const [item, setItem] = useState<QueueItem | null>(null);
  const [contractId, setContractId] = useState<string>("spot");
  const [kg, setKg] = useState("");
  const [reason, setReason] = useState("");
  const [requestKey, setRequestKey] = useState("");
  const [busy, setBusy] = useState(false);

  const queue = useQuery({ queryKey: ["trade-queue"], queryFn: async () => {
    const { data, error } = await (supabase as any).rpc("trade_allocation_queue");
    if (error) throw error; return data as QueueItem[];
  }});
  const contracts = useQuery({ queryKey: ["trade-contracts-signed"], queryFn: async () => {
    const { data, error } = await (supabase as any).from("buyer_contracts").select("id, contract_ref, buyer_name, quality, signed").eq("signed", true);
    if (error) throw error; return data as any[];
  }});

  const rows = useMemo(() => (queue.data ?? []).filter(r => r.bucket === bucket), [queue.data, bucket]);
  const counts = useMemo(() => ({
    needs: (queue.data ?? []).filter(r => r.bucket === "needs_allocation").length,
    review: (queue.data ?? []).filter(r => r.bucket === "review").length }), [queue.data]);

  const open = (r: QueueItem) => { setItem(r); setKg(String(r.remaining_kg)); setContractId("spot"); setReason(""); setRequestKey(crypto.randomUUID()); };

  const submit = async () => {
    if (!item) return; setBusy(true);
    const { data, error } = await (supabase as any).rpc("trade_allocate", { p_request_key: requestKey, p_kind: item.item_kind,
      p_item_id: item.item_id, p_contract_id: contractId === "spot" ? null : contractId, p_kg: Number(kg), p_spot_reason: contractId === "spot" ? reason : null });
    setBusy(false);
    if (error || !data?.ok) { toast.error(tradeError(data?.error ?? error?.message)); return; }
    toast.success("Allocation saved"); setItem(null);
    qc.invalidateQueries({ queryKey: ["trade-queue"] }); qc.invalidateQueries({ queryKey: ["trade-positions"] });
  };

  return (
    <Card>
      <CardHeader><CardTitle>Allocation queue</CardTitle>
        <p className="text-sm text-muted-foreground">Store releases and sales not linked to a release. Assign kilos to a signed contract or mark a spot sale. Allocation is not delivery.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={bucket} onValueChange={v => setBucket(v as any)}>
          <TabsList>
            <TabsTrigger value="needs_allocation">Needs allocation ({counts.needs})</TabsTrigger>
            <TabsTrigger value="review">Review — older records ({counts.review})</TabsTrigger>
          </TabsList>
        </Tabs>
        {queue.isError && <p className="text-destructive text-sm">Couldn't load the queue: {(queue.error as any)?.message}</p>}
        {queue.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : rows.length === 0 ? <p className="text-sm text-muted-foreground">Nothing here.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left border-b"><th className="p-2">Date</th><th>Type</th><th>Reference</th><th>Buyer</th><th>Grade</th><th className="text-right">Kg</th><th className="text-right">Allocated</th><th className="text-right">Remaining</th><th></th></tr></thead>
            <tbody>{rows.map(r => (
              <tr key={r.item_kind + r.item_id} className="border-b">
                <td className="p-2">{r.business_date}</td><td><Badge variant="outline">{r.item_kind === "release" ? "Store release" : "Sale"}</Badge></td>
                <td>{r.ref ?? "—"}</td><td>{r.buyer ?? "—"}</td><td>{r.quality ?? "—"}</td>
                <td className="text-right">{fmt(r.kg)}</td><td className="text-right">{fmt(r.allocated_kg)}</td><td className="text-right font-medium">{fmt(r.remaining_kg)}</td>
                <td className="p-2"><Button size="sm" onClick={() => open(r)}>Allocate</Button></td>
              </tr>))}</tbody>
          </table></div>)}
      </CardContent>
      <Dialog open={!!item} onOpenChange={o => !o && setItem(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Allocate {item?.ref ?? ""} — {fmt(item?.remaining_kg ?? 0)} kg left</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <label className="text-sm font-medium" htmlFor="alloc-contract">Contract</label>
            <Select value={contractId} onValueChange={setContractId}>
              <SelectTrigger id="alloc-contract"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="spot">Spot sale (no contract)</SelectItem>
                {(contracts.data ?? []).map(c => <SelectItem key={c.id} value={c.id}>{c.contract_ref} · {c.buyer_name} · {c.quality}</SelectItem>)}
              </SelectContent>
            </Select>
            <label className="text-sm font-medium" htmlFor="alloc-kg">Kilos</label>
            <Input id="alloc-kg" type="number" value={kg} onChange={e => setKg(e.target.value)} />
            {contractId === "spot" && (<><label className="text-sm font-medium" htmlFor="alloc-reason">Spot sale reason</label>
              <Input id="alloc-reason" value={reason} onChange={e => setReason(e.target.value)} /></>)}
            <p className="text-xs text-muted-foreground">Only signed contracts are listed. Part allocations leave the remainder in the queue.</p>
          </div>
          <DialogFooter><Button onClick={submit} disabled={busy}>Save allocation</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
