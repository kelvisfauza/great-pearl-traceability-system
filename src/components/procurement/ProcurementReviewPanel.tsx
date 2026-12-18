import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CheckCircle, XCircle, RefreshCw, Pencil, ClipboardCheck, User, Calendar, History, Eye, Printer } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { printMealPaymentReceipt } from '@/utils/mealPaymentReceipt';
import QuotationReviewPanel from '@/components/quotations/QuotationReviewPanel';
import ProviderReplyDialog from '@/components/procurement/ProviderReplyDialog';
import VendorAccounts from '@/components/vendors/VendorAccounts';
import VendorAccountSelector from '@/components/vendors/VendorAccountSelector';
import { vendorAction } from '@/hooks/useVendorAccounts';
import MealPlanTrail from '@/components/procurement/MealPlanTrail';
import { canClearVendorRequest, needsVendorAccount } from '@/lib/vendorAccountRules';

const PENDING_STATUSES = [
  'Pending',
  'Pending Admin',
  'Pending Admin Approval',
  'Pending Admin 2',
  'Pending Finance',
  'Finance Approved',
];

interface PendingRequest {
  meal_correction_pending?: boolean;
  meal_revision?: number;
  editable_description?: string | null;
  request_type?: string;
  service_provider_id?: string | null;
  source_table: string;
  id: string;
  title: string;
  type: string;
  description: string | null;
  amount: number | null;
  requestedby: string | null;
  requestedby_name: string | null;
  department: string | null;
  daterequested: string | null;
  status: string;
  created_at: string;
}

interface AdminOption {
  name: string;
  email: string;
}

interface ReviewRow {
  source_table: string;
  record_id: string;
  decision: string;
  notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  recommended_admin_name: string | null;
  recommended_admin_email: string | null;
  edited_amount: number | null;
  original_amount: number | null;
  return_reason?: string | null;
  returned_by?: string | null;
  returned_at?: string | null;
  return_count?: number | null;
}

const REVIEW_COLS = 'source_table,record_id,decision,notes,reviewed_by,reviewed_at,recommended_admin_name,recommended_admin_email,edited_amount,original_amount,return_reason,returned_by,returned_at,return_count';
const needsAction = (decision: string | undefined) => !decision || decision === 'pending' || decision === 'returned';

interface HistoryRow extends ReviewRow {
  title: string;
  requested_by: string | null;
  amount: number | null;
  current_status: string;
  request_type?: string;
  details: Record<string, string>;
}

const PROVIDER_LABEL: Record<string, string> = {
  meal_plan: 'Meal Plan',
  service_provider: 'Service Provider Payment',
  support_staff_per_diem: 'Support Staff Per Diem',
};

const money = (v: unknown) => `UGX ${Number(v || 0).toLocaleString('en-UG')}`;

const ProcurementReviewPanel = () => {
  const { toast } = useToast();
  const [requests, setRequests] = useState<PendingRequest[]>([]);
  const [reviews, setReviews] = useState<Record<string, ReviewRow>>({});
  const [admins, setAdmins] = useState<AdminOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [detailRow, setDetailRow] = useState<HistoryRow | null>(null);
  const [printingReceipt, setPrintingReceipt] = useState<string | null>(null);

  const [dialog, setDialog] = useState<{
    open: boolean;
    request: PendingRequest | null;
    decision: 'approved' | 'rejected';
  }>({ open: false, request: null, decision: 'approved' });
  const [notes, setNotes] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [vendorId, setVendorId] = useState('');

  const load = useCallback(async () => {
    try {
      const [{ data: reqs }, { data: providers }, { data: revs }, { data: staff }] = await Promise.all([
        (supabase as any)
          .from('approval_requests')
          .select('id,title,type,description,amount,requestedby,requestedby_name,department,daterequested,status,created_at')
          .in('status', PENDING_STATUSES)
          .order('created_at', { ascending: false })
          .limit(200),
        (supabase as any)
          .from('provider_submission_requests')
          .select('id,request_type,provider_name,phone,amount,description,status,created_at,invoice_number,paper_document_number,requested_payment_method,service_provider_id,meal_correction_pending,meal_revision')
          .in('status', ['pending', 'awaiting_finance'])
          .order('created_at', { ascending: false })
          .limit(200),
        (supabase as any)
          .from('procurement_reviews')
          .select(REVIEW_COLS),
        (supabase as any)
          .from('employees')
          .select('name,email,role,disabled')
          .not('email', 'is', null),
      ]);

      const approvalRows: PendingRequest[] = ((reqs || []) as any[])
        .filter((r) => String(r.type || '').toLowerCase() !== 'leave')
        // Personal wallet withdrawals go Admin -> Finance only; Procurement never reviews them.
        .filter((r) => !/withdraw|failed payout|retry/i.test(`${r.type || ''} ${r.title || ''}`))
        .map((r) => ({ ...r, source_table: 'approval_requests' }));

      const providerRows: PendingRequest[] = ((providers || []) as any[]).filter(r => r.status === 'pending' || r.meal_correction_pending).map((r) => ({
        source_table: 'provider_submission_requests',
        request_type: r.request_type,
        meal_correction_pending: r.meal_correction_pending,
        meal_revision: r.meal_revision,
        editable_description: r.description,
        service_provider_id: r.service_provider_id,
        id: r.id,
        title: `${PROVIDER_LABEL[String(r.request_type)] || 'Provider Request'} — ${r.provider_name || 'Unnamed'}`,
        type: PROVIDER_LABEL[String(r.request_type)] || String(r.request_type || 'Provider Request'),
        description: [(r.paper_document_number || r.invoice_number) ? `Document: ${r.paper_document_number || r.invoice_number}` : '', r.requested_payment_method ? `Payment: ${r.requested_payment_method === 'cash' ? 'Cash' : `Mobile money to ${r.phone}`}` : '', r.description || ''].filter(Boolean).join('\n') || null,
        amount: r.amount,
        requestedby: r.phone || null,
        requestedby_name: r.provider_name || null,
        department: 'Procurement',
        daterequested: null,
        status: r.status,
        created_at: r.created_at,
      }));

      setRequests([...providerRows, ...approvalRows].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      ));

      const map: Record<string, ReviewRow> = {};
      ((revs || []) as ReviewRow[]).forEach((r) => { map[`${r.source_table}:${r.record_id}`] = r; });
      setReviews(map);

      setAdmins(
        ((staff || []) as any[])
          .filter((s) => s.disabled !== true && String(s.role || '').toLowerCase().includes('admin') && s.email)
          .map((s) => ({ name: s.name || s.email, email: String(s.email).toLowerCase() })),
      );

      // Review history: decided reviews with the live status of the underlying request
      const { data: hist } = await (supabase as any)
        .from('procurement_reviews')
        .select(REVIEW_COLS)
        .not('decision', 'in', '("pending","returned")')
        .order('reviewed_at', { ascending: false })
        .limit(50);

      const histRows = (hist || []) as ReviewRow[];
      const approvalIds = histRows.filter((r) => r.source_table === 'approval_requests').map((r) => r.record_id);
      const providerIds = histRows.filter((r) => r.source_table === 'provider_submission_requests').map((r) => r.record_id);

      const lookup: Record<string, { title: string; requested_by: string | null; amount: number | null; status: string; request_type?: string; details: Record<string, string> }> = {};

      // Turn a raw DB row into labelled, human-readable detail lines (skip internal/empty fields)
      const SKIP_FIELDS = new Set(['id', 'created_at', 'updated_at', 'reviewed_by', 'reviewed_at', 'recommended_admin_name', 'recommended_admin_email']);
      const toLabel = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      const buildDetails = (row: Record<string, any>): Record<string, string> => {
        const out: Record<string, string> = {};
        Object.entries(row).forEach(([k, v]) => {
          if (SKIP_FIELDS.has(k) || v === null || v === undefined || v === '') return;
          if (typeof v === 'object') return;
          let val = String(v);
          if (k.includes('amount') || k === 'total' || k.endsWith('_cost') || k.endsWith('_price')) val = money(v);
          else if (k.includes('date') || k.endsWith('_at')) { const d = new Date(val); if (!isNaN(d.getTime())) val = d.toLocaleString(); }
          out[toLabel(k)] = val;
        });
        return out;
      };

      if (approvalIds.length) {
        const { data } = await (supabase as any)
          .from('approval_requests')
          .select('*')
          .in('id', approvalIds);
        ((data || []) as any[]).forEach((r) => {
          lookup[r.id] = { title: r.title || 'Request', requested_by: r.requestedby_name || r.requestedby, amount: r.amount, status: r.status, details: buildDetails(r) };
        });
      }
      if (providerIds.length) {
        const { data } = await (supabase as any)
          .from('provider_submission_requests')
          .select('*')
          .in('id', providerIds);
        ((data || []) as any[]).forEach((r) => {
          lookup[r.id] = {
            title: `${PROVIDER_LABEL[String(r.request_type)] || 'Provider Request'}${r.paper_document_number || r.invoice_number ? ` ${r.paper_document_number || r.invoice_number}` : ''} — ${r.provider_name || 'Unnamed'}`,
            requested_by: r.provider_name,
            amount: r.amount,
            status: r.status,
            request_type: r.request_type,
            details: buildDetails(r),
          };
        });
      }

      setHistory((histRows.map((r) => ({
        ...r,
        title: lookup[r.record_id]?.title || 'Request (removed)',
        requested_by: lookup[r.record_id]?.requested_by || null,
        amount: lookup[r.record_id]?.amount ?? r.edited_amount ?? r.original_amount,
        current_status: lookup[r.record_id]?.status || 'unknown',
        request_type: lookup[r.record_id]?.request_type,
        details: lookup[r.record_id]?.details || {},
      }))! as any));
    } catch (err) {
      console.error('Failed to load procurement review queue:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); const timer = window.setInterval(load, 15000); return () => window.clearInterval(timer); }, [load]);

  const pendingCount = useMemo(
    () => requests.filter((r) => needsAction(reviews[`${r.source_table}:${r.id}`]?.decision)).length,
    [requests, reviews],
  );

  const openDialog = (request: PendingRequest, decision: 'approved' | 'rejected') => {
    const existing = reviews[`${request.source_table}:${request.id}`];
    setDialog({ open: true, request, decision });
    setNotes(existing?.notes || '');
    setAmount(String(request.amount ?? ''));
    setDescription(request.editable_description ?? request.description ?? '');
    setAdminEmail(existing?.recommended_admin_email || '');
    setVendorId(request.service_provider_id || '');
  };

  const submit = async () => {
    const request = dialog.request;
    if (!request) return;
    setSaving(true);
    try {
      if (request.meal_correction_pending) {
        if (dialog.decision !== 'approved') throw new Error('Finance retains the decision to release or reject this Admin-approved plan.');
        const { data, error } = await (supabase as any).rpc('submit_meal_correction', {
          p_id: request.id, p_revision: request.meal_revision ?? 0,
          p_amount: Number(amount), p_description: description, p_notes: notes || null,
        });
        if (error) throw error;
        if (!data?.ok) throw new Error(data?.error || 'Correction could not be submitted');
        toast({ title: 'Correction submitted', description: data.message });
        setDialog({ open: false, request: null, decision: 'approved' });
        await load();
        return;
      }
      if (dialog.decision === 'approved' && !canClearVendorRequest(request.source_table, request.request_type || '', vendorId)) {
        throw new Error('Choose a vendor account before sending this request for approval. New vendors can be created in Vendor accounts.');
      }
      if (request.source_table === 'provider_submission_requests' && vendorId && vendorId !== request.service_provider_id) {
        await vendorAction('link', { request: request.id, vendor: vendorId });
      }
      const editedAmount = Number(amount);
      const changedAmount = editedAmount > 0 && editedAmount !== Number(dialog.request!.amount || 0);
      const changedDescription = description !== (dialog.request!.description || '');

      const { data, error } = await (supabase as any).rpc('submit_procurement_review', {
        _source_table: dialog.request!.source_table,
        _record_id: dialog.request!.id,
        _decision: dialog.decision,
        _notes: notes || null,
        _recommended_admin_email: adminEmail || null,
        _recommended_admin_name: admins.find((a) => a.email === adminEmail)?.name || null,
        _edited_amount: changedAmount ? editedAmount : null,
        _edited_description: changedDescription ? description : null,
        _request_title: dialog.request!.title,
        _requested_by: dialog.request!.requestedby_name || dialog.request!.requestedby,
        _amount: Number(dialog.request!.amount || 0),
      });

      if (error) throw error;
      if (data && data.ok === false) throw new Error(data.error);

      // Show the decision immediately, before the reload finishes
      const key = `${dialog.request!.source_table}:${dialog.request!.id}`;
      setReviews((prev) => ({
        ...prev,
        [key]: {
          source_table: request.source_table,
          record_id: request.id,
          decision: dialog.decision,
          notes: notes || null,
          reviewed_by: prev[key]?.reviewed_by || 'You',
          reviewed_at: new Date().toISOString(),
          recommended_admin_name: admins.find((a) => a.email === adminEmail)?.name || null,
          recommended_admin_email: adminEmail || null,
          edited_amount: changedAmount ? editedAmount : null,
          original_amount: Number(request.amount || 0),
        },
      }));

      // Notify the chosen administrator (email + SMS)
      supabase.functions.invoke('procurement-review-notify', {
        body: { mode: 'reviewed', source_table: dialog.request!.source_table, record_id: dialog.request!.id },
      }).catch((e) => console.error('Admin notification failed:', e));

      toast({
        title: dialog.decision === 'approved' ? 'Cleared for admin approval' : 'Rejected at procurement',
        description: adminEmail
          ? `${admins.find((a) => a.email === adminEmail)?.name || adminEmail} has been notified by email and SMS.`
          : 'All administrators have been notified by email and SMS.',
      });

      setDialog({ open: false, request: null, decision: 'approved' });
      await load();

    } catch (err: any) {
      console.error('Procurement review failed:', err);
      toast({ title: 'Review failed', description: err?.message || 'Could not save this review', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const decisionBadge = (decision: string) => {
    if (decision === 'approved') return <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300">Cleared by procurement</Badge>;
    if (decision === 'rejected') return <Badge variant="destructive">Rejected at procurement</Badge>;
    if (decision === 'returned') return <Badge className="bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300">Sent back by admin — edit &amp; resubmit</Badge>;
    return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">Awaiting your review</Badge>;
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-amber-600" />
              <CardTitle>Procurement Review — First Stage</CardTitle>
            </div>
            <CardDescription>
              Check meal plans, service provider payments, requisitions and other money requests before they
              reach administration. You can correct the amount or details, then choose which administrator approves.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">{pendingCount} awaiting review</Badge>
            <Button variant="outline" size="sm" onClick={load}>
              <RefreshCw className="h-4 w-4 mr-2" /> Refresh
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="queue">
          <TabsList className="mb-4">
            <TabsTrigger value="queue">Review queue ({pendingCount})</TabsTrigger>
            <TabsTrigger value="quotations">Quotations</TabsTrigger>
            <TabsTrigger value="vendors">Vendor accounts</TabsTrigger>
            <TabsTrigger value="history">
              <History className="h-4 w-4 mr-1" /> Review history
            </TabsTrigger>
          </TabsList>
          <TabsContent value="queue">
        {loading ? (
          <div className="flex justify-center p-6">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          </div>
        ) : requests.length === 0 ? (
          <div className="text-center py-8">
            <CheckCircle className="h-10 w-10 text-green-500 mx-auto mb-3" />
            <p className="text-muted-foreground">No money requests are waiting for review.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((request) => {
              const review = reviews[`${request.source_table}:${request.id}`];
              const decision = review?.decision || 'pending';
              return (
                <div key={request.id} className="border rounded-lg p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium truncate">{request.title}</p>
                        <Badge variant="outline">{request.type}</Badge>
                        {needsVendorAccount(request.source_table, request.request_type || '') && <Badge variant="outline">{request.service_provider_id ? 'Vendor attached' : 'Vendor not attached'}</Badge>}
                        {request.meal_correction_pending ? <Badge variant="secondary">Correction requested · Admin approved</Badge> : decisionBadge(decision)}
                      </div>
                      {request.description && (
                        <p className="text-sm text-muted-foreground mt-1">{request.description}</p>
                      )}
                    </div>
                    <p className="text-lg font-semibold whitespace-nowrap">{money(request.amount)}</p>
                  </div>

                  <div className="flex items-center gap-6 text-xs text-muted-foreground flex-wrap">
                    <span className="flex items-center gap-1">
                      <User className="h-3 w-3" />
                      {request.requestedby_name || request.requestedby || 'Unknown'} · {request.department || 'N/A'}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {request.daterequested || new Date(request.created_at).toLocaleDateString()}
                    </span>
                  </div>

                  {review && decision === 'returned' && (
                    <div className="text-xs rounded p-3 space-y-1 bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800">
                      <p className="font-semibold text-orange-800 dark:text-orange-200">
                        {request.meal_correction_pending ? 'Automatic checks' : `Administrator ${review.returned_by || ''}`} sent this back{review.returned_at ? ` on ${new Date(review.returned_at).toLocaleString()}` : ''}
                        {Number(review.return_count || 0) > 1 ? ` (returned ${review.return_count} times)` : ''}.
                      </p>
                      <p><strong>What to change:</strong> {review.return_reason || 'See administrator instructions'}</p>
                      {review.notes && <p><strong>Your earlier observations:</strong> {review.notes}</p>}
                      {request.meal_correction_pending
                        ? <p>Admin approval is retained. Submit corrected item prices for automatic rechecking. Finance may release this plan unchanged first.</p>
                        : <p>Use <em>Edit details</em> to correct the amount or description, then approve and send it back for admin approval.</p>}
                    </div>
                  )}

                  {review && !needsAction(decision) && (
                    <div className="text-xs bg-muted rounded p-2 space-y-1">
                      <p><strong>Reviewed by:</strong> {review.reviewed_by} · {review.reviewed_at ? new Date(review.reviewed_at).toLocaleString() : ''}</p>
                      {review.recommended_admin_name && <p><strong>Sent to:</strong> {review.recommended_admin_name}</p>}
                      {review.notes && <p><strong>Observations:</strong> {review.notes}</p>}
                      {review.edited_amount != null && (
                        <p><strong>Amount corrected:</strong> {money(review.original_amount)} → {money(review.edited_amount)}</p>
                      )}
                      {review.return_reason && <p><strong>Last admin instruction:</strong> {review.return_reason}</p>}
                      <p><strong>Current stage:</strong> {request.status}</p>
                    </div>
                  )}

                  {request.request_type === 'meal_plan' && <MealPlanTrail submissionId={request.id} />}
                  {needsAction(decision) ? (
                    <div className="flex items-center gap-2 flex-wrap">
                      <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={() => openDialog(request, 'approved')}>
                        <CheckCircle className="h-4 w-4 mr-2" /> {request.meal_correction_pending ? 'Correct & resubmit' : 'Approve & send to admin'}
                      </Button>
                      {!request.meal_correction_pending && <Button size="sm" variant="destructive" onClick={() => openDialog(request, 'rejected')}>
                        <XCircle className="h-4 w-4 mr-2" /> Reject
                      </Button>}
                      <Button size="sm" variant="outline" onClick={() => openDialog(request, 'approved')}>
                        <Pencil className="h-4 w-4 mr-2" /> Edit details
                      </Button>
                      {request.source_table === 'provider_submission_requests' && (
                        <ProviderReplyDialog submissionId={request.id} title={request.title} />
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Your decision is final and cannot be changed. You can only follow this request from here.
                    </p>
                  )}

                </div>
              );
            })}
          </div>
        )}
          </TabsContent>
          <TabsContent value="quotations">
            <QuotationReviewPanel />
          </TabsContent>
          <TabsContent value="vendors"><VendorAccounts /></TabsContent>
          <TabsContent value="history">
            {history.length === 0 ? (
              <div className="text-center py-8">
                <History className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">No reviewed requests yet. Your decisions will appear here.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {history.map((h) => (
                  <div key={`${h.source_table}:${h.record_id}`} className="border rounded-lg p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <p className="font-medium truncate">{h.title}</p>
                        {decisionBadge(h.decision)}
                        <Badge variant="outline">Now: {h.current_status}</Badge>
                        {h.request_type === 'meal_plan' && <MealPlanTrail submissionId={h.record_id} />}
                      </div>
                      <p className="font-semibold whitespace-nowrap">{money(h.amount)}</p>
                    </div>
                    <div className="flex items-center gap-6 text-xs text-muted-foreground flex-wrap">
                      {h.requested_by && (
                        <span className="flex items-center gap-1"><User className="h-3 w-3" />{h.requested_by}</span>
                      )}
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        Reviewed {h.reviewed_at ? new Date(h.reviewed_at).toLocaleString() : ''}
                      </span>
                    </div>
                    <div className="text-xs bg-muted rounded p-2 space-y-1">
                      <p><strong>Reviewed by:</strong> {h.reviewed_by}</p>
                      {h.recommended_admin_name && <p><strong>Sent to:</strong> {h.recommended_admin_name}</p>}
                      {h.notes && <p><strong>Observations:</strong> {h.notes}</p>}
                      {h.edited_amount != null && (
                        <p><strong>Amount corrected:</strong> {money(h.original_amount)} → {money(h.edited_amount)}</p>
                      )}
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      <Button size="sm" variant="outline" onClick={() => setDetailRow(h)}>
                        <Eye className="h-4 w-4 mr-2" /> View full details
                      </Button>
                      {h.source_table === 'provider_submission_requests' && h.request_type === 'meal_plan' && h.current_status === 'paid' && (
                        <Button size="sm" variant="outline" disabled={printingReceipt !== null} onClick={async () => {
                          setPrintingReceipt(h.record_id);
                          try { await printMealPaymentReceipt(h.record_id); }
                          catch (e) { toast({ title: 'Receipt not printed', description: e instanceof Error ? e.message : 'Try again.', variant: 'destructive' }); }
                          finally { setPrintingReceipt(null); }
                        }}>
                          <Printer className="h-4 w-4 mr-2" /> {printingReceipt === h.record_id ? 'Preparing…' : 'Print payment receipt'}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>

      <Dialog open={!!detailRow} onOpenChange={(open) => !open && setDetailRow(null)}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detailRow?.title || 'Request details'}</DialogTitle>
          </DialogHeader>
          {detailRow && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                {decisionBadge(detailRow.decision)}
                <Badge variant="outline">Now: {detailRow.current_status}</Badge>
                <span className="font-semibold">{money(detailRow.amount)}</span>
              </div>
              <div className="border rounded-lg divide-y text-sm">
                {Object.entries(detailRow.details).map(([label, value]) => (
                  <div key={label} className="grid grid-cols-3 gap-2 px-3 py-2">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="col-span-2 break-words">{value}</span>
                  </div>
                ))}
                {Object.keys(detailRow.details).length === 0 && (
                  <p className="px-3 py-4 text-muted-foreground">No extra details were recorded for this request.</p>
                )}
              </div>
              <div className="text-xs bg-muted rounded p-2 space-y-1">
                <p><strong>Reviewed by:</strong> {detailRow.reviewed_by} · {detailRow.reviewed_at ? new Date(detailRow.reviewed_at).toLocaleString() : ''}</p>
                {detailRow.recommended_admin_name && <p><strong>Sent to:</strong> {detailRow.recommended_admin_name}</p>}
                {detailRow.notes && <p><strong>Observations:</strong> {detailRow.notes}</p>}
                {detailRow.edited_amount != null && (
                  <p><strong>Amount corrected:</strong> {money(detailRow.original_amount)} → {money(detailRow.edited_amount)}</p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={dialog.open} onOpenChange={(open) => !open && setDialog({ open: false, request: null, decision: 'approved' })}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {dialog.request?.meal_correction_pending ? 'Correct approved meal plan' : dialog.decision === 'approved' ? 'Clear request for administration' : 'Reject request'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {dialog.request && !dialog.request.meal_correction_pending && needsVendorAccount(dialog.request.source_table, dialog.request.request_type || '') && <VendorAccountSelector value={vendorId} onChange={setVendorId} />}
            <div>
              <Label>Amount (UGX)</Label>
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={dialog.decision === 'rejected'}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Correct the amount if the request was filed wrongly. The admin sees your correction.
              </p>
            </div>
            <div>
              <Label>Request details</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                disabled={dialog.decision === 'rejected'}
              />
            </div>
            <div>
              <Label>{dialog.decision === 'approved' ? 'Your observations for the admin' : 'Reason for rejection'}</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="What did you verify or find?" />
            </div>
            {dialog.decision === 'approved' && !dialog.request?.meal_correction_pending && (
              <div>
                <Label>Send to which administrator?</Label>
                <Select value={adminEmail} onValueChange={setAdminEmail}>
                  <SelectTrigger>
                    <SelectValue placeholder="All administrators" />
                  </SelectTrigger>
                  <SelectContent>
                    {admins.map((a) => (
                      <SelectItem key={a.email} value={a.email}>{a.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">
                  They receive an email and SMS immediately. Leave empty to notify all administrators.
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog({ open: false, request: null, decision: 'approved' })}>
              Cancel
            </Button>
            <Button
              onClick={submit}
              disabled={saving || (dialog.decision === 'rejected' && !notes.trim()) || (dialog.decision === 'approved' && !dialog.request?.meal_correction_pending && Boolean(dialog.request) && !canClearVendorRequest(dialog.request?.source_table || '', dialog.request?.request_type || '', vendorId))}
              className={dialog.decision === 'approved' ? 'bg-green-600 hover:bg-green-700' : ''}
              variant={dialog.decision === 'rejected' ? 'destructive' : 'default'}
            >
              {saving ? 'Saving...' : dialog.request?.meal_correction_pending ? 'Submit correction & recheck' : dialog.decision === 'approved' ? 'Approve & notify admin' : 'Reject request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default ProcurementReviewPanel;
