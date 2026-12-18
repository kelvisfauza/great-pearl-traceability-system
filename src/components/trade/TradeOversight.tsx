import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { contractPosition, type WeightBasis } from "@/lib/trade/contractAllocationRules";
import { tradeError } from "./AllocationQueue";

const kampalaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kampala" }).format(new Date());
const fmt = (n: number | null) => n === null ? "—" : Number(n).toLocaleString();
const statusLabel: Record<string, string> = { running: "Running", expiring_soon: "Expiring soon", fulfilled: "Fulfilled", expired_with_balance: "Expired with balance" };
const flagLabel: Record<string, string> = { weight_basis_missing: "Weight basis not set", buyer_receipt_missing: "Buyer receipt missing", quantity_difference: "Quantity difference" };

export default function TradeOversight() {
  const qc = useQueryClient();
  const today = kampalaToday();
  const [ext, setExt] = useState<any | null>(null);
  const [extKg, setExtKg] = useState(""); const [extEnd, setExtEnd] = useState(""); const [extDoc, setExtDoc] = useState(""); const [extReason, setExtReason] = useState("");
  const [resolve, setResolve] = useState<any | null>(null); const [resolution, setResolution] = useState("");

  const data = useQuery({ queryKey: ["trade-positions"], queryFn: async () => {
    const sb = supabase as any;
    const [c, e, x, cl, ex, legacy] = await Promise.all([
      sb.from("buyer_contracts").select("*").order("delivery_period_end", { ascending: false }),
      sb.from("trade_allocation_entries").select("*").order("created_at", { ascending: false }),
      sb.from("contract_extensions").select("*").order("created_at", { ascending: false }),
      sb.from("store_clearance_forms").select("id, total_weight_kg, dispatch_report_id"),
      sb.from("trade_exceptions").select("*").order("created_at", { ascending: false }),
      sb.from("contract_allocations").select("contract_id, sale_id, allocated_kg"),
    ]);
    for (const r of [c, e, x, cl, ex, legacy]) if (r.error) throw r.error;
    const dispIds = (cl.data as any[]).map(r => r.dispatch_report_id).filter(Boolean);
    const d = dispIds.length ? await sb.from("dispatch_monitoring_forms").select("id, buyer_weight, receipt_attached, total_weight_store").in("id", dispIds) : { data: [] };
    if (d.error) throw d.error;
    return { contracts: c.data, entries: e.data, extensions: x.data, clearances: cl.data, exceptions: ex.data, legacy: legacy.data, dispatch: d.data } as Record<string, any[]>;
  }});

  const positions = useMemo(() => {
    if (!data.data) return [];
    const { contracts, entries, extensions, clearances, legacy, dispatch } = data.data;
    const clMap = new Map(clearances!.map(r => [r.id, r])); const dMap = new Map(dispatch!.map(r => [r.id, r]));
    return contracts!.map(c => {
      const ap = extensions!.filter(x => x.contract_id === c.id && x.status === "approved");
      const periodEnd = [c.delivery_period_end, ...ap.map(x => x.new_end_date).filter(Boolean)].sort().pop();
      const terms = { id: c.id, contractedKg: Number(c.total_quantity) + ap.reduce((s, x) => s + Number(x.extra_kg), 0), quality: c.quality ?? "",
        periodStart: c.delivery_period_start, periodEnd, signed: !!c.signed, weightBasis: (c.weight_basis as WeightBasis) ?? null };
      const allocs = [
        ...entries!.map(e => ({ contractId: e.contract_id, kg: Number(e.kg), active: e.status === "active", itemId: e.clearance_id ?? e.sale_id })),
        ...legacy!.map(l => ({ contractId: l.contract_id, kg: Number(l.allocated_kg), active: true, itemId: l.sale_id })),
      ];
      let dispatched = 0, store = 0, accepted: number | null = 0;
      for (const e of entries!.filter(e => e.contract_id === c.id && e.status === "active" && e.clearance_id)) {
        const cl = clMap.get(e.clearance_id); const dm = cl?.dispatch_report_id ? dMap.get(cl.dispatch_report_id) : null;
        dispatched += Number(e.kg); store += Number(e.kg);
        if (!dm || dm.buyer_weight == null || !dm.receipt_attached) accepted = null;
        else if (accepted !== null) accepted += Number(e.kg) * (Number(dm.buyer_weight) / Number(dm.total_weight_store || cl.total_weight_kg || 1));
      }
      if (dispatched === 0) accepted = null;
      const pos = contractPosition(terms, allocs, { dispatchedKg: dispatched, acceptedKg: accepted === null ? null : Math.round(accepted), storeKg: store }, today);
      return { c, terms, pos, pending: extensions!.filter(x => x.contract_id === c.id && x.status === "pending") };
    });
  }, [data.data, today]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["trade-positions"] });

  const setContract = async (id: string, patch: Record<string, any>) => {
    const { error } = await (supabase as any).from("buyer_contracts").update(patch).eq("id", id).select("id").single();
    if (error) toast.error(error.message); else { toast.success("Contract updated"); refresh(); qc.invalidateQueries({ queryKey: ["trade-contracts-signed"] }); }
  };
  const call = async (fn: string, args: Record<string, any>, ok: string) => {
    const { data: r, error } = await (supabase as any).rpc(fn, args);
    if (error || !r?.ok) { toast.error(tradeError(r?.error ?? error?.message)); return false; }
    toast.success(ok); refresh(); return true;
  };

  if (data.isError) return <p className="text-destructive text-sm">Couldn't load contracts: {(data.error as any)?.message}</p>;
  if (data.isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const openEx = (data.data!["exceptions"] ?? []).filter(e => e.status === "open");

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle>Contract positions</CardTitle>
          <p className="text-sm text-muted-foreground">Kampala date {today}. Credited kilos follow each contract's signed weight basis; missing evidence is flagged, never closed.</p></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left border-b"><th className="p-2">Contract</th><th>Status</th><th className="text-right">Contracted</th><th className="text-right">Reserved</th><th className="text-right">Dispatched</th><th className="text-right">Accepted</th><th className="text-right">Credited</th><th className="text-right">Outstanding</th><th>Signed / basis</th><th></th></tr></thead>
            <tbody>{positions.map(({ c, terms, pos, pending }) => (
              <tr key={c.id} className="border-b align-top">
                <td className="p-2"><div className="font-medium">{c.contract_ref}</div><div className="text-xs text-muted-foreground">{c.buyer_name} · {c.quality} · ends {terms.periodEnd}</div>
                  <div className="flex flex-wrap gap-1 mt-1">{pos.flags.map(f => <Badge key={f} variant="destructive">{flagLabel[f] ?? f}{f === "quantity_difference" ? ` ${fmt(pos.acceptanceDifferenceKg)} kg` : ""}</Badge>)}</div></td>
                <td><Badge variant="outline">{statusLabel[pos.status]}</Badge></td>
                <td className="text-right">{fmt(pos.contractedKg)}</td><td className="text-right">{fmt(pos.reservedKg)}</td><td className="text-right">{fmt(pos.dispatchedKg)}</td>
                <td className="text-right">{fmt(pos.acceptedKg)}</td><td className="text-right">{fmt(pos.creditedKg)}</td><td className="text-right font-medium">{fmt(pos.outstandingKg)}</td>
                <td className="space-y-1 py-2">
                  {c.signed ? <Badge>Signed {c.signed_at ?? ""}</Badge> : <Button size="sm" variant="outline" disabled={!c.document_path} title={c.document_path ? "" : "Upload the signed contract first"} onClick={() => setContract(c.id, { signed: true, signed_at: today })}>Mark signed</Button>}
                  <Select value={c.weight_basis ?? ""} onValueChange={v => setContract(c.id, { weight_basis: v })}>
                    <SelectTrigger className="h-8 w-36" aria-label="Weight basis"><SelectValue placeholder="Weight basis" /></SelectTrigger>
                    <SelectContent><SelectItem value="store">Store weight</SelectItem><SelectItem value="dispatch">Dispatch weight</SelectItem><SelectItem value="accepted">Buyer-accepted</SelectItem></SelectContent>
                  </Select>
                </td>
                <td className="p-2 space-y-1">
                  <Button size="sm" variant="outline" onClick={() => { setExt(c); setExtKg(""); setExtEnd(""); setExtDoc(c.document_path ?? ""); setExtReason(""); }}>Extension</Button>
                  {pending.map(x => (<div key={x.id} className="text-xs border rounded p-1">+{fmt(x.extra_kg)} kg {x.new_end_date ? `to ${x.new_end_date}` : ""} by {x.requested_by}
                    <div className="flex gap-1 mt-1"><Button size="sm" onClick={() => call("trade_decide_extension", { p_id: x.id, p_approve: true }, "Extension approved")}>Approve</Button>
                    <Button size="sm" variant="outline" onClick={() => call("trade_decide_extension", { p_id: x.id, p_approve: false }, "Extension rejected")}>Reject</Button></div></div>))}
                </td>
              </tr>))}</tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Trade exceptions ({openEx.length} open)</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {positions.filter(p => p.pos.status === "expiring_soon" || p.pos.flags.length).map(p => (
              <Button key={p.c.id} size="sm" variant="outline" onClick={() => call("trade_raise_exception", { p_kind: p.pos.flags.includes("quantity_difference") ? "quantity_difference" : p.pos.flags.includes("buyer_receipt_missing") ? "missing_buyer_receipt" : "expiring_contract",
                p_contract: p.c.id, p_clearance: null, p_sale: null, p_details: [statusLabel[p.pos.status], ...p.pos.flags.map(f => flagLabel[f] ?? f)].join(", "), p_owner: "Trade", p_due: today }, "Exception raised")}>
                Raise for {p.c.contract_ref}</Button>))}
          </div>
          {openEx.length === 0 ? <p className="text-sm text-muted-foreground">No open exceptions.</p> : openEx.map(e => (
            <div key={e.id} className="flex items-center justify-between border rounded p-2 text-sm">
              <div><Badge variant="outline">{e.kind.replace(/_/g, " ")}</Badge> {e.details} <span className="text-muted-foreground">· owner {e.owner ?? "—"} · due {e.due_date ?? "—"}</span></div>
              <Button size="sm" onClick={() => { setResolve(e); setResolution(""); }}>Resolve</Button>
            </div>))}
        </CardContent>
      </Card>

      <Dialog open={!!ext} onOpenChange={o => !o && setExt(null)}>
        <DialogContent><DialogHeader><DialogTitle>Request extension — {ext?.contract_ref}</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <label className="text-sm" htmlFor="ext-kg">Extra kilos</label><Input id="ext-kg" type="number" value={extKg} onChange={e => setExtKg(e.target.value)} />
            <label className="text-sm" htmlFor="ext-end">New end date</label><Input id="ext-end" type="date" value={extEnd} onChange={e => setExtEnd(e.target.value)} />
            <label className="text-sm" htmlFor="ext-doc">Signed extension document (file path)</label><Input id="ext-doc" value={extDoc} onChange={e => setExtDoc(e.target.value)} />
            <label className="text-sm" htmlFor="ext-reason">Reason</label><Input id="ext-reason" value={extReason} onChange={e => setExtReason(e.target.value)} />
            <p className="text-xs text-muted-foreground">A different administrator must approve before it counts.</p>
          </div>
          <DialogFooter><Button onClick={async () => { if (await call("trade_request_extension", { p_contract: ext.id, p_extra_kg: Number(extKg || 0), p_new_end: extEnd || null, p_doc: extDoc, p_reason: extReason }, "Extension requested")) setExt(null); }}>Submit</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!resolve} onOpenChange={o => !o && setResolve(null)}>
        <DialogContent><DialogHeader><DialogTitle>Resolve exception</DialogTitle></DialogHeader>
          <label className="text-sm" htmlFor="ex-res">Resolution</label><Input id="ex-res" value={resolution} onChange={e => setResolution(e.target.value)} />
          <DialogFooter><Button onClick={async () => { if (await call("trade_resolve_exception", { p_id: resolve.id, p_resolution: resolution }, "Exception resolved")) setResolve(null); }}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
