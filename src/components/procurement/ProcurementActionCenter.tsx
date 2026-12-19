import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@/lib/router-compat";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

import { useToast } from "@/hooks/use-toast";
import {
  actionCounts, groupActions, lastDeliveries, procurementActions, severityLabel,
  type ActionItem, type Severity,
} from "@/lib/procurementActions";
import {
  AlertTriangle, CalendarClock, PackageX, Handshake, UserX, Wallet,
  RefreshCw, Printer, CheckCircle2, ListChecks, Truck,
  Phone, MessageSquare, ExternalLink, Loader2,
} from "lucide-react";

const sevStyles: Record<Severity, string> = {
  critical: "border-destructive/40 bg-destructive/5",
  warning: "border-amber-500/40 bg-amber-500/5",
  info: "border-primary/30 bg-primary/5",
};

const DAILY_TASKS = [
  "Review yesterday's purchases against the store intake records",
  "Confirm today's approved buying price is published to all stations",
  "Follow up on suppliers who booked coffee but have not delivered",
  "Update supplier profiles captured in the field (phone, bank, origin)",
  "Reconcile the Comprehensive Report variances (purchases vs clearance vs sales)",
  "Chase outstanding supplier advances due for recovery",
];

const WEEKLY_TASKS = [
  "Review supplier performance ranking and flag under-performers",
  "Renegotiate prices with the top 10 suppliers by volume",
  "Review buyer contract fulfilment and plan the coming week's dispatch",
  "Close or extend expired bookings",
  "Verify all supplier contracts are approved and filed with signed copies",
  "Submit the weekly procurement summary to management",
];

// Every saved delivery, a page at a time: a supplier's last delivery can be older than the newest few thousand,
// and missing it would list that supplier as never having delivered.
const allDeliveries = async () => {
  const rows: { supplier_id: string | null; supplier_name: string; date: string; kilograms: number }[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase
      .from("coffee_records").select("supplier_id,supplier_name,date,kilograms")
      .order("date", { ascending: false }).order("id")
      .range(offset, offset + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return rows;
};

const ProcurementActionCenter = () => {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState<string | null>(null);
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [preview, setPreview] = useState<ActionItem | null>(null);
  const [draft, setDraft] = useState("");
  const { toast } = useToast();
  const navigate = useNavigate();

  const defaultMessage = (item: ActionItem) =>
    item.smsMessage || `Dear ${item.supplierName || item.title}, please contact Great Agro Coffee procurement on 0393101103.`;

  const openPreview = (item: ActionItem) => {
    if (!item.phone) {
      toast({ title: "No phone number", description: `${item.title} has no phone number on file.`, variant: "destructive" });
      return;
    }
    setDraft(defaultMessage(item));
    setPreview(item);
  };

  const sendReminder = async () => {
    const item = preview;
    if (!item || !item.phone) return;
    const message = draft.trim();
    if (!message) {
      toast({ title: "Empty message", description: "Type the message to send.", variant: "destructive" });
      return;
    }
    setSending(item.id);
    try {
      const { error } = await supabase.functions.invoke("send-sms", {
        body: {
          phone: item.phone,
          message,
          userName: item.supplierName || item.title,
          messageType: "procurement_reminder",
        },
      });
      if (error) throw error;
      setSent(p => ({ ...p, [item.id]: true }));
      setPreview(null);
      toast({ title: "Reminder sent", description: `SMS delivered to ${item.title} via BulkSMS.` });
    } catch (e: any) {
      toast({ title: "Reminder failed", description: e?.message || "Could not send the SMS.", variant: "destructive" });
    } finally {
      setSending(null);
    }
  };


  const { data, isFetching, refetch } = useQuery({
    queryKey: ["procurement-action-center"],
    queryFn: async () => {
      const [suppliers, records, bookings, supContracts, buyContracts, advances] = await Promise.all([
        supabase.from("suppliers").select("id,name,phone,origin,bank_name,account_number,date_registered").limit(2000),
        allDeliveries(),
        supabase.from("coffee_bookings").select("id,supplier_name,coffee_type,booked_quantity_kg,delivered_quantity_kg,remaining_quantity_kg,expected_delivery_date,expiry_date,status").limit(1000),
        supabase.from("supplier_contracts").select("id,supplier_name,kilograms_expected,status,approval_status,date,advance_given").limit(1000),
        supabase.from("buyer_contracts").select("id,contract_ref,buyer_name,total_quantity,allocated_quantity,delivery_period_end,status").limit(1000),
        supabase.from("supplier_advances").select("id,supplier_id,amount_ugx,outstanding_ugx,is_closed,issued_at").limit(1000),
      ]);
      return {
        suppliers: suppliers.data || [],
        records,
        bookings: bookings.data || [],
        supContracts: supContracts.data || [],
        buyContracts: buyContracts.data || [],
        advances: advances.data || [],
      };
    },
    staleTime: 60_000,
  });

  const items = useMemo<ActionItem[]>(() => {
    if (!data) return [];
    const todayKg = data.records
      .filter(r => new Date(r.date).toDateString() === new Date().toDateString())
      .reduce((s, r) => s + Number(r.kilograms || 0), 0);
    return procurementActions(
      { ...data, lastDelivery: lastDeliveries(data.records), todayKg },
      { now: Date.now(), formatDay: d => new Date(d).toLocaleDateString() },
    );
  }, [data]);

  const grouped = useMemo(() => groupActions(items), [items]);

  const counts = useMemo(() => actionCounts(items), [items]);

  const groupIcon = (g: string) => {
    if (g.includes("Never delivered") || g.includes("Dormant")) return UserX;
    if (g.includes("Overdue")) return PackageX;
    if (g.includes("expiring")) return CalendarClock;
    if (g.includes("Buyer")) return Handshake;
    if (g.includes("Advances")) return Wallet;
    if (g.includes("Daily")) return Truck;
    return AlertTriangle;
  };

  const checklist = (title: string, list: string[], prefix: string) => (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2"><ListChecks className="h-4 w-4" />{title}</CardTitle>
        <CardDescription>Tick items as the team completes them. Resets each session.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {list.map((t, idx) => {
          const key = `${prefix}-${idx}`;
          return (
            <label key={key} className="flex items-start gap-3 text-sm cursor-pointer">
              <Checkbox checked={!!done[key]} onCheckedChange={(v) => setDone(p => ({ ...p, [key]: !!v }))} />
              <span className={done[key] ? "line-through text-muted-foreground" : ""}>{t}</span>
            </label>
          );
        })}
        <div className="pt-2 text-xs text-muted-foreground">
          {list.filter((_, i) => done[`${prefix}-${i}`]).length} of {list.length} completed
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Procurement Action Center</h2>
          <p className="text-sm text-muted-foreground">Live follow-ups generated from suppliers, bookings, contracts and advances.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? "animate-spin" : ""}`} />Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4 mr-2" />Print
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Urgent", value: counts.critical, cls: "text-destructive" },
          { label: "Follow up", value: counts.warning, cls: "text-amber-600" },
          { label: "Housekeeping", value: counts.info, cls: "text-primary" },
          { label: "Total actions", value: items.length, cls: "text-foreground" },
        ].map(s => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className={`text-2xl font-bold ${s.cls}`}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="alerts">
        <TabsList>
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
          <TabsTrigger value="daily">Daily tasks</TabsTrigger>
          <TabsTrigger value="weekly">Weekly tasks</TabsTrigger>
        </TabsList>

        <TabsContent value="alerts" className="mt-4">
          {grouped.length === 0 ? (
            <Card><CardContent className="p-10 text-center text-muted-foreground">
              <CheckCircle2 className="h-8 w-8 mx-auto mb-2 text-primary" />
              {isFetching ? "Loading procurement signals…" : "Nothing outstanding. Procurement is fully up to date."}
            </CardContent></Card>
          ) : (
            <div className="space-y-4">
              {grouped.map(([group, list]) => {
                const Icon = groupIcon(group);
                return (
                  <Card key={group}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Icon className="h-4 w-4" />{group}
                        <Badge variant="secondary">{list.length}</Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ScrollArea className={list.length > 6 ? "h-72 pr-3" : ""}>
                        <div className="space-y-2">
                          {list.map(i => (
                            <div key={i.id} className={`rounded-md border p-3 ${sevStyles[i.severity]}`}>
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <p className="font-medium text-sm">{i.title}</p>
                                  <p className="text-xs text-muted-foreground mt-0.5">{i.detail}</p>
                                </div>
                                <Badge variant={i.severity === "critical" ? "destructive" : "outline"} className="shrink-0 capitalize">
                                  {severityLabel(i.severity)}
                                </Badge>
                              </div>
                              {(i.phone || i.supplierId) && (
                                <div className="flex flex-wrap gap-2 mt-2">
                                  {i.phone && (
                                    <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                                      <a href={`tel:${i.phone}`}><Phone className="h-3 w-3 mr-1" />Call {i.phone}</a>
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant={sent[i.id] ? "secondary" : "default"}
                                    className="h-7 text-xs"
                                    disabled={!i.phone || sending === i.id}
                                    onClick={() => openPreview(i)}
                                  >
                                    {sending === i.id
                                      ? <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                                      : <MessageSquare className="h-3 w-3 mr-1" />}
                                    {sent[i.id] ? "Reminder sent" : "Send reminder"}
                                  </Button>
                                  {i.supplierId && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 text-xs"
                                      onClick={() => navigate(`/suppliers?supplier=${i.supplierId}`)}
                                    >
                                      <ExternalLink className="h-3 w-3 mr-1" />Open profile
                                    </Button>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="daily" className="mt-4">{checklist("Daily procurement routine", DAILY_TASKS, "d")}</TabsContent>
        <TabsContent value="weekly" className="mt-4">{checklist("Weekly procurement routine", WEEKLY_TASKS, "w")}</TabsContent>
      </Tabs>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Review message before sending</DialogTitle>
            <DialogDescription>
              To {preview?.supplierName || preview?.title} · {preview?.phone} · via BulkSMS
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={6}
            className="text-sm"
          />
          <p className="text-xs text-muted-foreground">
            {draft.length} characters · {Math.max(1, Math.ceil(draft.length / 160))} SMS part(s)
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreview(null)}>Cancel</Button>
            <Button onClick={sendReminder} disabled={!!sending}>
              {sending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <MessageSquare className="h-4 w-4 mr-1" />}
              Send SMS
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
};

export default ProcurementActionCenter;
