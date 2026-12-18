import { useAutomationControls } from "@/hooks/useAutomationControls";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CalendarDays, Check, Mail, Pencil, X } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type LeaveRow = {
  id: string;
  requestedby: string;
  status: string;
  created_at: string;
  details: any;
};

const statusKey = (s: string) => {
  const v = (s || "").toLowerCase();
  if (v === "approved") return "approved";
  if (v === "rejected" || v === "expired") return "rejected";
  return "pending";
};

const fmt = (d?: string) => {
  try { return d ? format(new Date(d), "EEE dd MMM yyyy") : "—"; } catch { return d || "—"; }
};

const daysBetween = (a: string, b: string) => {
  if (!a || !b) return 0;
  const diff = (new Date(b).getTime() - new Date(a).getTime()) / 86400000;
  return diff >= 0 ? Math.round(diff) + 1 : 0;
};

const parseDetails = (d: any) => {
  if (typeof d === "string") { try { return JSON.parse(d); } catch { return {}; } }
  return d || {};
};

const LeaveRequests = () => {
  const { employee } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState("pending");
  const [editing, setEditing] = useState<LeaveRow | null>(null);
  const [acting, setActing] = useState<{ row: LeaveRow; action: "approved" | "rejected" } | null>(null);
  const [form, setForm] = useState({ start: "", end: "", days: 0, type: "", note: "" });
  const [oof, setOof] = useState({ on: false, message: "" });
  const { data: automation } = useAutomationControls();
  const [busy, setBusy] = useState(false);

  const ANNUAL_ENTITLEMENT = 21; // days per year

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin-leave-requests"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("approval_requests")
        .select("id, requestedby, status, created_at, details")
        .ilike("type", "leave")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      const parsed = (data || []).map((r: any) => ({ ...r, details: parseDetails(r.details) })) as LeaveRow[];
      // Auto-expire pending requests whose leave dates have already passed
      const today = format(new Date(), "yyyy-MM-dd");
      const stale = parsed.filter((r) => statusKey(r.status) === "pending" && r.details?.end_date && r.details.end_date < today);
      for (const r of stale) {
        const details = { ...r.details, expired_auto: true, expired_at: new Date().toISOString() };
        await supabase.from("approval_requests").update({ status: "expired", details, updated_at: new Date().toISOString() } as any).eq("id", r.id);
        r.status = "expired";
        r.details = details;
        // Best-effort email to the employee
        try {
          await supabase.functions.invoke("send-transactional-email", {
            body: {
              templateName: "general-notification",
              recipientEmail: r.requestedby,
              idempotencyKey: `leave-expired-${r.id}`,
              templateData: {
                title: "Leave Request Expired",
                recipientName: "there",
                message: `Your ${details.leave_type || "leave"} request (${fmt(details.start_date)} to ${fmt(details.end_date)}) was not approved in time and has been marked as an expired request.\n\nIf you still need this leave, please submit a new request or contact management.`,
              },
            },
          });
        } catch { /* email is best-effort */ }
      }
      return parsed;
    },
  });

  // All approved Annual Leave this year (separate query so the 500-row page window can't understate usage)
  const year = new Date().getFullYear();
  const { data: approvedAnnual = [] } = useQuery({
    queryKey: ["leave-annual-used", year],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("approval_requests")
        .select("requestedby, status, details")
        .ilike("type", "leave")
        .in("status", ["Approved", "approved"])
        .limit(2000);
      if (error) throw error;
      return (data || []).map((r: any) => ({ ...r, details: parseDetails(r.details) }));
    },
  });

  // Annual leave balance per employee: 21 days entitlement minus approved Annual Leave days this year
  const balances = useMemo(() => {
    const used: Record<string, number> = {};
    approvedAnnual.forEach((r: any) => {
      const d = r.details;
      if ((d.leave_type || "").toLowerCase() !== "annual leave") return;
      if (!d.start_date || !d.start_date.startsWith(String(year))) return;
      used[r.requestedby] = (used[r.requestedby] || 0) + (Number(d.days) || 0);
    });
    const map: Record<string, { used: number; left: number }> = {};
    Object.entries(used).forEach(([email, u]) => (map[email] = { used: u, left: Math.max(0, ANNUAL_ENTITLEMENT - u) }));
    return map;
  }, [approvedAnnual, year]);

  const { data: names = {} } = useQuery({
    queryKey: ["leave-employee-names", rows.map((r) => r.requestedby).join(",")],
    enabled: rows.length > 0,
    queryFn: async () => {
      const emails = Array.from(new Set(rows.map((r) => r.requestedby)));
      const { data } = await supabase.from("employees").select("name, email, phone").in("email", emails);
      const map: Record<string, { name: string; phone?: string }> = {};
      (data || []).forEach((e: any) => (map[e.email] = { name: e.name, phone: e.phone }));
      return map;
    },
  });

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, rejected: 0, all: rows.length };
    rows.forEach((r) => c[statusKey(r.status)]++);
    return c;
  }, [rows]);

  const ongoing = useMemo(() => {
    const now = new Date();
    const today = format(now, "yyyy-MM-dd");
    const dayMs = 24 * 60 * 60 * 1000;
    return rows
      .filter((r) => statusKey(r.status) === "approved" && r.details?.start_date && r.details?.end_date && r.details.start_date <= today && r.details.end_date >= today)
      .map((r) => {
        const left = Math.round((new Date(r.details.end_date + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / dayMs) + 1;
        return { row: r, left };
      })
      .sort((a, b) => a.left - b.left);
  }, [rows]);

  const visible = rows.filter((r) => tab === "all" || statusKey(r.status) === tab);

  const sourceLabel = (d: any) => {
    const v = (d?.submitted_via || "").toLowerCase();
    if (d?.teams_hr_message_id || v === "teams") return "Teams";
    if (v === "email") return "Email";
    return "System";
  };

  const openEdit = (row: LeaveRow) => {
    const d = row.details;
    setForm({ start: d.start_date || "", end: d.end_date || "", days: Number(d.days) || 0, type: d.leave_type || "", note: d.approval_note || "" });
    setEditing(row);
  };

  const sendEmail = async (row: LeaveRow, status: string, d: any) => {
    const name = names[row.requestedby]?.name?.split(" ")[0] || "there";
    const approved = status === "approved";
    const message = approved
      ? `Your ${d.leave_type || "leave"} request has been approved for ${d.days} day${d.days === 1 ? "" : "s"}:\n\n- From: ${fmt(d.start_date)}\n- To: ${fmt(d.end_date)}${d.approval_note ? `\n\nNote: ${d.approval_note}` : ""}\n\nWhile on leave the system will be in read-only mode for your account.`
      : `Your ${d.leave_type || "leave"} request (${fmt(d.start_date)} to ${fmt(d.end_date)}) was not approved and has been marked as an expired request.${d.approval_note ? `\n\nReason: ${d.approval_note}` : ""}\n\nIf you still need this leave, please submit a new request or contact management.`;
    const { data, error } = await supabase.functions.invoke("send-transactional-email", {
      body: {
        templateName: "general-notification",
        recipientEmail: row.requestedby,
        idempotencyKey: `leave-${status}-${row.id}-${Date.now()}`,
        templateData: { title: approved ? "Your Leave Has Been Approved" : "Leave Request Update", recipientName: name, message },
      },
    });
    if (error || (data as any)?.ok === false) throw new Error((data as any)?.error || error?.message || "Email failed");
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    const details = { ...editing.details, start_date: form.start, end_date: form.end, days: Number(form.days), leave_type: form.type, approval_note: form.note || undefined, edited_by: employee?.email, edited_at: new Date().toISOString() };
    const { error } = await supabase.from("approval_requests").update({ details, updated_at: new Date().toISOString() } as any).eq("id", editing.id);
    setBusy(false);
    if (error) return toast({ title: "Could not save", description: error.message, variant: "destructive" });
    toast({ title: "Leave request updated" });
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["admin-leave-requests"] });
  return undefined;
};

  const decide = async () => {
    if (!acting) return;
    const { row, action } = acting;
    if (action === "rejected" && !form.note.trim()) {
      return toast({ title: "Reason required", description: "Please give a reason for rejecting this leave request.", variant: "destructive" });
    }
    setBusy(true);
    const details = { ...row.details, approval_note: form.note || row.details.approval_note, decided_by: employee?.email, decided_at: new Date().toISOString(), confirmation_email_sent: false };
    const update: any = { status: action === "rejected" ? "expired" : action, details, updated_at: new Date().toISOString() };
    if (action === "approved") { update.admin_approved = true; update.finance_approved = true; }
    const { error } = await supabase.from("approval_requests").update(update).eq("id", row.id);
    if (error) { setBusy(false); return toast({ title: "Could not update", description: error.message, variant: "destructive" }); }
    try {
      await sendEmail(row, action, details);
      await supabase.from("approval_requests").update({ details: { ...details, confirmation_email_sent: true, confirmation_email_at: new Date().toISOString() } } as any).eq("id", row.id);
      toast({ title: action === "approved" ? "Leave approved" : "Leave rejected", description: "Confirmation email sent." });
    } catch (e: any) {
      toast({ title: "Saved, but email failed", description: "Use Resend email to try again.", variant: "destructive" });
    }
    if (action === "approved" && oof.on && oof.message.trim()) {
      const { data: r, error: fe } = await supabase.functions.invoke("entra-directory", { body: { outOfOffice: "set", requestId: row.id, message: oof.message.trim() } });
      if (fe || !r?.ok) toast({ title: "Leave approved, but Outlook reply not set", description: r?.error || fe?.message || "Microsoft refused the request", variant: "destructive" });
      else toast({ title: "Outlook out-of-office set", description: r.message });
    }
    setBusy(false);
    setActing(null);
    qc.invalidateQueries({ queryKey: ["admin-leave-requests"] });
  return undefined;
};

  const resend = async (row: LeaveRow) => {
    try {
      await sendEmail(row, statusKey(row.status), row.details);
      await supabase.from("approval_requests").update({ details: { ...row.details, confirmation_email_sent: true, confirmation_email_at: new Date().toISOString() } } as any).eq("id", row.id);
      toast({ title: "Email sent" });
      qc.invalidateQueries({ queryKey: ["admin-leave-requests"] });
    } catch (e: any) {
      toast({ title: "Email failed", description: e.message, variant: "destructive" });
    }
  };

  return (
    <DashboardLayout title="Leave Requests" subtitle="All leave requests from the system, email and Teams">
      <div className="space-y-4">
        <div className="rounded-lg border bg-card p-4">
          <div className="flex items-center gap-2 mb-3">
            <CalendarDays className="h-4 w-4 text-primary" />
            <h2 className="font-semibold text-foreground">On leave now ({ongoing.length})</h2>
          </div>
          {ongoing.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nobody is on leave today.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ongoing.map(({ row, left }) => (
                <div key={row.id} className="rounded-md border bg-muted/40 p-3">
                  <p className="font-medium text-foreground">{names[row.requestedby]?.name || row.requestedby}</p>
                  <p className="text-xs text-muted-foreground">{row.details.leave_type || "Leave"} · {fmt(row.details.start_date)} → {fmt(row.details.end_date)}</p>
                  <p className="mt-2 text-sm">
                    <span className="text-2xl font-bold text-primary">{left}</span>{" "}
                    <span className="text-muted-foreground">{left === 1 ? "day left (last day today)" : "days left"}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">Back on {fmt(format(new Date(new Date(row.details.end_date + "T00:00:00").getTime() + 86400000), "yyyy-MM-dd"))}</p>
                </div>
              ))}
            </div>
          )}
        </div>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="pending">Pending ({counts.pending})</TabsTrigger>
            <TabsTrigger value="approved">Approved ({counts.approved})</TabsTrigger>
            <TabsTrigger value="rejected">Rejected ({counts.rejected})</TabsTrigger>
            <TabsTrigger value="all">All ({counts.all})</TabsTrigger>
          </TabsList>
        </Tabs>

        {isLoading ? (
          <p className="text-muted-foreground text-sm">Loading…</p>
        ) : visible.length === 0 ? (
          <div className="card-modern p-8 text-center text-muted-foreground">No leave requests here.</div>
        ) : (
          <div className="grid gap-3">
            {visible.map((row) => {
              const d = row.details;
              const s = statusKey(row.status);
              return (
                <div key={row.id} className="card-modern p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-foreground">{names[row.requestedby]?.name || row.requestedby}</p>
                      <p className="text-xs text-muted-foreground">{row.requestedby} · submitted {fmt(row.created_at)}</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Badge variant="outline">{sourceLabel(d)}</Badge>
                      <Badge variant={s === "approved" ? "default" : s === "rejected" ? "destructive" : "secondary"}>{s === "rejected" ? "expired request" : s}</Badge>
                      {s !== "pending" && (
                        <Badge variant="outline">{d.confirmation_email_sent ? "Email sent" : "Email not sent"}</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <CalendarDays className="h-4 w-4 text-primary" />
                    <span className="font-medium">{d.leave_type || "Leave"}</span>
                    <span className="text-muted-foreground">{fmt(d.start_date)} → {fmt(d.end_date)} · {d.days ?? "?"} day(s)</span>
                  </div>
                  {(() => {
                    const b = balances[row.requestedby] || { used: 0, left: ANNUAL_ENTITLEMENT };
                    return (
                      <p className="text-xs text-muted-foreground">
                        Annual leave balance {year}: <span className="font-medium text-foreground">{b.left} of {ANNUAL_ENTITLEMENT} days left</span> ({b.used} used)
                      </p>
                    );
                  })()}
                  {d.reason && <p className="text-sm text-muted-foreground whitespace-pre-line line-clamp-4">{d.reason}</p>}
                  {d.approval_note && <p className="text-sm"><span className="font-medium">Note:</span> {d.approval_note}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => openEdit(row)}><Pencil className="h-4 w-4 mr-1" />Edit</Button>
                    {s !== "approved" && (
                      <Button size="sm" onClick={() => { setForm((f) => ({ ...f, note: d.approval_note || "" })); setOof({ on: false, message: `Thank you for your email. I am on leave from ${fmt(d.start_date)} to ${fmt(d.end_date)} with limited access to email. I will reply when I return.` }); setActing({ row, action: "approved" }); }}><Check className="h-4 w-4 mr-1" />Approve</Button>
                    )}
                    {s !== "rejected" && (
                      <Button size="sm" variant="destructive" onClick={() => { setForm((f) => ({ ...f, note: "" })); setActing({ row, action: "rejected" }); }}><X className="h-4 w-4 mr-1" />Reject</Button>
                    )}
                    {s !== "pending" && (
                      <Button size="sm" variant="ghost" onClick={() => resend(row)}><Mail className="h-4 w-4 mr-1" />Resend email</Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit leave request</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Leave type</Label><Input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Start date</Label><Input type="date" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value, days: daysBetween(e.target.value, form.end) })} /></div>
              <div><Label>End date</Label><Input type="date" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value, days: daysBetween(form.start, e.target.value) })} /></div>
            </div>
            <div><Label>Days</Label><Input type="number" min={0} value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })} /></div>
            <div><Label>Note to employee</Label><Textarea value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. Sunday is a work day" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={busy || !form.start || !form.end}>Save changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!acting} onOpenChange={(o) => !o && setActing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{acting?.action === "approved" ? "Approve leave" : "Reject leave"}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            {acting && `${names[acting.row.requestedby]?.name || acting.row.requestedby}: ${fmt(acting.row.details.start_date)} → ${fmt(acting.row.details.end_date)} (${acting.row.details.days} days). A confirmation email will be sent.`}
          </p>
          <div><Label>{acting?.action === "approved" ? "Note (optional)" : "Reason"}</Label><Textarea value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
          {acting?.action === "approved" && automation?.outlook_ooo !== false && (
            <div className="space-y-2 rounded-md border p-3">
              <label className="flex items-center gap-2 text-sm font-medium"><Checkbox checked={oof.on} onCheckedChange={(v) => setOof({ ...oof, on: v === true })} />Set Outlook out-of-office reply</label>
              {oof.on && <>
                <Textarea value={oof.message} onChange={(e) => setOof({ ...oof, message: e.target.value })} rows={4} maxLength={2000} />
                <p className="text-xs text-muted-foreground">Starts automatically on the first leave day and stops after the last day (Uganda time).</p>
              </>}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setActing(null)}>Cancel</Button>
            <Button variant={acting?.action === "approved" ? "default" : "destructive"} onClick={decide} disabled={busy || (acting?.action === "rejected" && !form.note.trim()) || (acting?.action === "approved" && oof.on && oof.message.trim().length < 5)}>
              {busy ? "Working…" : acting?.action === "approved" ? "Approve & email" : "Reject & email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

export default LeaveRequests;
