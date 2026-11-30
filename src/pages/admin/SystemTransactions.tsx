import React, { useState, useEffect, useMemo } from 'react';
import { getSpecificWithdrawalLabel } from '@/lib/transactionLabel';
import Layout from '@/components/Layout';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ArrowUpRight, ArrowDownLeft, Search, Loader2, Send, Star, Gift,
  Smartphone, Briefcase, Minus, FileText, RotateCcw, Filter, RefreshCw,
  AlertTriangle, ChevronDown, Printer, CheckCircle, XCircle, Clock
} from 'lucide-react';
import { format } from 'date-fns';

interface SystemLedgerEntry {
  id: string;
  user_id: string;
  entry_type: string;
  amount: number;
  reference: string;
  metadata: any;
  created_at: string;
  source_category?: string;
  // joined
  employee_name?: string;
  employee_email?: string;
}

const ENTRY_LABELS: Record<string, { label: string; color: string }> = {
  LOYALTY_REWARD: { label: 'Loyalty Reward', color: 'bg-amber-100 text-amber-800' },
  DEPOSIT: { label: 'Deposit', color: 'bg-green-100 text-green-800' },
  WITHDRAWAL: { label: 'Withdrawal', color: 'bg-red-100 text-red-800' },
  BONUS: { label: 'Bonus', color: 'bg-purple-100 text-purple-800' },
  ADJUSTMENT: { label: 'Adjustment', color: 'bg-gray-100 text-gray-800' },
  LOAN_DISBURSEMENT: { label: 'Loan Disbursement', color: 'bg-blue-100 text-blue-800' },
  LOAN_REPAYMENT: { label: 'Loan Repayment', color: 'bg-orange-100 text-orange-800' },
  LOAN_RECOVERY: { label: 'Loan Recovery', color: 'bg-red-100 text-red-800' },
  
};

const SystemTransactions = () => {
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const [entries, setEntries] = useState<SystemLedgerEntry[]>([]);
  const [employees, setEmployees] = useState<Record<string, { name: string; email: string }>>({});
  const [loading, setLoading] = useState(true);
  const [limit, setLimit] = useState(100);
  const [hasMore, setHasMore] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [reverseModal, setReverseModal] = useState<SystemLedgerEntry | null>(null);
  const [detailEntry, setDetailEntry] = useState<SystemLedgerEntry | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reversing, setReversing] = useState(false);
  const [reversalRequests, setReversalRequests] = useState<any[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [approveNotes, setApproveNotes] = useState('');
  const [approveModal, setApproveModal] = useState<any>(null);
  const [rejectModal, setRejectModal] = useState<any>(null);
  const [rejectNotes, setRejectNotes] = useState('');
  const [processing, setProcessing] = useState(false);
  const fetchEmployees = async () => {
    const { data } = await supabase.from('employees').select('name, email, auth_user_id');
    const map: Record<string, { name: string; email: string }> = {};
    (data || []).forEach(e => {
      if (e.auth_user_id) map[e.auth_user_id] = { name: e.name, email: e.email };
      // Also map by email for unified user id lookups
      map[e.email] = { name: e.name, email: e.email };
    });
    setEmployees(map);
    return map;
  };

  const fetchEntries = async (count: number) => {
    setLoading(true);
    try {
      let query = supabase
        .from('ledger_entries')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(count);

      if (typeFilter !== 'all') {
        query = query.eq('entry_type', typeFilter);
      }

      const { data, error } = await query;
      if (error) throw error;
      setEntries((data || []) as SystemLedgerEntry[]);
      setHasMore((data || []).length === count);
    } catch (err) {
      console.error('Error fetching transactions:', err);
      toast({ title: 'Error loading transactions', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const fetchReversalRequests = async () => {
    setLoadingRequests(true);
    try {
      const { data, error } = await supabase
        .from('transfer_reversal_requests')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setReversalRequests(data || []);
    } catch (err) {
      console.error('Error fetching reversal requests:', err);
    } finally {
      setLoadingRequests(false);
    }
  };

  const handleApproveReversal = async () => {
    if (!approveModal) return;
    setProcessing(true);
    try {
      const { data, error } = await supabase.rpc('approve_transfer_reversal', {
        p_request_id: approveModal.id,
        p_notes: approveNotes || null,
      });
      if (error) throw error;
      const result = typeof data === 'string' ? JSON.parse(data) : data;
      if (!result?.success) throw new Error(result?.error || 'Approval failed');
      if (result.is_partial) {
        toast({
          title: 'Partial Reversal',
          description: `UGX ${result.refunded_amount?.toLocaleString()} refunded to ${result.sender_name}. UGX ${result.pending_remainder?.toLocaleString()} remains pending (receiver had insufficient funds).`,
        });
      } else {
        toast({
          title: 'Reversal Approved',
          description: `UGX ${result.amount?.toLocaleString()} fully reversed. ${result.sender_name} refunded, ${result.receiver_name} debited.`,
        });
      }
      setApproveNotes('');
      setApproveModal(null);
      fetchReversalRequests();
      fetchEntries(limit);
    } catch (err: any) {
      toast({ title: 'Approval Failed', description: err.message, variant: 'destructive' });
    } finally {
      setProcessing(false);
    }
  };

  const handleRejectReversal = async () => {
    if (!rejectModal) return;
    setProcessing(true);
    try {
      const { data, error } = await supabase.rpc('reject_transfer_reversal', {
        p_request_id: rejectModal.id,
        p_notes: rejectNotes || null,
      });
      if (error) throw error;
      const result = typeof data === 'string' ? JSON.parse(data) : data;
      if (!result?.success) throw new Error(result?.error || 'Rejection failed');
      toast({ title: 'Reversal Rejected', description: 'The sender has been notified.' });
      setRejectModal(null);
      setRejectNotes('');
      fetchReversalRequests();
    } catch (err: any) {
      toast({ title: 'Rejection Failed', description: err.message, variant: 'destructive' });
    } finally {
      setProcessing(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
    fetchReversalRequests();
  }, []);

  useEffect(() => {
    fetchEntries(limit);
  }, [limit, typeFilter]);

  const getMeta = (entry: SystemLedgerEntry) => {
    if (!entry.metadata) return null;
    try {
      return typeof entry.metadata === 'string' ? JSON.parse(entry.metadata) : entry.metadata;
    } catch { return null; }
  };

  const getEmployeeInfo = (userId: string) => {
    return employees[userId] || null;
  };

  const getDisplayLabel = (entry: SystemLedgerEntry) => {
    const meta = getMeta(entry);
    if (meta?.type === 'wallet_transfer') {
      return entry.amount < 0 ? '📤 Sent Money' : '📥 Received Money';
    }
    if (meta?.type === 'transfer_reversal') {
      return '🔄 Transfer Reversal';
    }
    if (entry.entry_type === 'DEPOSIT' && (meta?.source === 'loan_disbursement' || entry.reference?.startsWith('LOAN-DISBURSE'))) {
      return '💰 Loan Disbursement';
    }
    if ((entry.entry_type === 'WITHDRAWAL' || entry.entry_type === 'ADJUSTMENT') && meta?.loan_id) {
      return '🏦 Loan Recovery';
    }
    return getSpecificWithdrawalLabel(entry as any) || ENTRY_LABELS[entry.entry_type]?.label || entry.entry_type;
  };

  const getTransferDetails = (entry: SystemLedgerEntry) => {
    const meta = getMeta(entry);
    if (!meta) return null;
    if (meta.type === 'wallet_transfer') {
      if (entry.amount < 0) {
        return { direction: 'to', name: meta.to_name, email: meta.to_email };
      }
      return { direction: 'from', name: meta.from_name, email: meta.from_email };
    }
    if (meta.type === 'transfer_reversal') {
      if (entry.amount > 0) {
        return { direction: 'refund from', name: meta.from_name, email: meta.from_email };
      }
      return { direction: 'deducted for', name: meta.to_name, email: meta.to_email };
    }
    return null;
  };

  const isReversible = (entry: SystemLedgerEntry) => {
    const meta = getMeta(entry);
    return meta?.type === 'wallet_transfer' && meta?.reversed !== 'true' && meta?.reversed !== true && meta?.reversed !== 'partial';
  };

  const handleReverse = async () => {
    if (!reverseModal || !reverseReason.trim()) return;
    setReversing(true);
    try {
      const { data, error } = await supabase.rpc('reverse_wallet_transfer', {
        p_ledger_entry_id: reverseModal.id,
        p_admin_reason: reverseReason.trim(),
      });
      if (error) throw error;
      const result = typeof data === 'string' ? JSON.parse(data) : data;
      if (!result?.success) throw new Error(result?.error || 'Reversal failed');

      if (result.is_partial) {
        toast({
          title: 'Partial Reversal',
          description: `UGX ${result.refunded_amount?.toLocaleString()} refunded to ${result.sender_name}. UGX ${result.pending_remainder?.toLocaleString()} remains pending (receiver had insufficient funds).`,
        });
      } else {
        toast({
          title: 'Transfer Reversed',
          description: `UGX ${result.amount?.toLocaleString()} fully reversed. ${result.sender_name} refunded, ${result.receiver_name} debited.`,
        });
      }
      setReverseModal(null);
      setReverseReason('');
      fetchEntries(limit);
    } catch (err: any) {
      toast({ title: 'Reversal Failed', description: err.message, variant: 'destructive' });
    } finally {
      setReversing(false);
    }
  };

  const filtered = useMemo(() => {
    if (!search.trim()) return entries;
    const q = search.toLowerCase();
    return entries.filter(e => {
      const emp = getEmployeeInfo(e.user_id);
      const meta = getMeta(e);
      return (
        emp?.name?.toLowerCase().includes(q) ||
        emp?.email?.toLowerCase().includes(q) ||
        e.reference?.toLowerCase().includes(q) ||
        meta?.to_name?.toLowerCase().includes(q) ||
        meta?.from_name?.toLowerCase().includes(q) ||
        meta?.to_email?.toLowerCase().includes(q) ||
        meta?.from_email?.toLowerCase().includes(q) ||
        getDisplayLabel(e).toLowerCase().includes(q)
      );
    });
  }, [entries, search, employees]);

  // Stats
  const stats = useMemo(() => {
    const transfers = entries.filter(e => getMeta(e)?.type === 'wallet_transfer');
    const transfersOut = transfers.filter(e => e.amount < 0);
    const totalTransferred = transfersOut.reduce((s, e) => s + Math.abs(e.amount), 0);
    const withdrawals = entries.filter(e => e.entry_type === 'WITHDRAWAL' && getMeta(e)?.type !== 'wallet_transfer' && getMeta(e)?.type !== 'transfer_reversal');
    const totalWithdrawn = withdrawals.reduce((s, e) => s + Math.abs(e.amount), 0);
    const reversals = entries.filter(e => getMeta(e)?.type === 'transfer_reversal' && e.amount > 0);
    const totalReversed = reversals.reduce((s, e) => s + e.amount, 0);
    return { transfers: transfersOut.length, totalTransferred, withdrawals: withdrawals.length, totalWithdrawn, reversals: reversals.length, totalReversed };
  }, [entries]);

  const printTransactions = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const rows = filtered.map(e => {
      const emp = getEmployeeInfo(e.user_id);
      const isCredit = e.amount > 0;
      const transfer = getTransferDetails(e);
      const meta = getMeta(e);
      let detail = getDisplayLabel(e);
      if (transfer) detail += ` (${transfer.direction} ${transfer.name || transfer.email || 'Unknown'})`;
      const reversed = meta?.reversed === 'true' ? ' [REVERSED]' : '';

      return `<tr>
        <td style="padding:4px 8px;border-bottom:1px solid #eee;font-size:11px">${format(new Date(e.created_at), 'MMM dd, yyyy h:mm a')}</td>
        <td style="padding:4px 8px;border-bottom:1px solid #eee;font-size:11px">${emp?.name || e.user_id}<br/><span style="font-size:10px;color:#888">${emp?.email || ''}</span></td>
        <td style="padding:4px 8px;border-bottom:1px solid #eee;font-size:11px">${detail}${reversed}</td>
        <td style="padding:4px 8px;border-bottom:1px solid #eee;font-size:11px;text-align:right;color:${isCredit ? '#15803d' : '#b91c1c'};font-weight:600">${isCredit ? '+' : ''}${e.amount.toLocaleString()}</td>
        <td style="padding:4px 8px;border-bottom:1px solid #eee;font-size:10px">${e.reference || ''}</td>
      </tr>`;
    }).join('');

    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>System Transactions</title>
      <style>body{font:12px/1.4 system-ui;margin:0;padding:20px}table{width:100%;border-collapse:collapse}th{text-align:left;padding:6px 8px;border-bottom:2px solid #333;font-size:11px}@media print{.no-print{display:none}}</style>
    </head><body onload="window.print();">
      <div style="max-width:900px;margin:0 auto">
        <h2 style="margin:0 0 4px">Great Agro Coffee</h2>
        <h3 style="margin:0 0 16px;font-weight:normal;color:#555">System Transactions Report</h3>
        <div style="margin-bottom:12px;font-size:12px">
          <strong>Date:</strong> ${format(new Date(), 'MMMM dd, yyyy')}<br/>
          <strong>Total Records:</strong> ${filtered.length}
        </div>
        <table>
          <thead><tr><th>Date</th><th>User</th><th>Type</th><th style="text-align:right">Amount (UGX)</th><th>Reference</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div style="margin-top:20px;font-size:10px;color:#888">Printed on ${new Date().toLocaleString()}</div>
      </div>
    </body></html>`);
    printWindow.document.close();
  };

  if (!isAdmin()) {
    return (
      <Layout title="Access Denied" subtitle="Administrator access required">
        <Card>
          <CardContent className="py-12 text-center">
            <AlertTriangle className="h-12 w-12 text-destructive mx-auto mb-4" />
            <p className="text-lg font-medium">You do not have permission to access this page.</p>
          </CardContent>
        </Card>
      </Layout>
    );
  }

  return (
    <Layout title="System Transactions" subtitle="Monitor all wallet transactions across the system">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-orange-100">
                <Send className="h-5 w-5 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Wallet Transfers</p>
                <p className="text-xl font-bold">{stats.transfers}</p>
                <p className="text-xs text-muted-foreground">UGX {stats.totalTransferred.toLocaleString()}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-red-100">
                <ArrowUpRight className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Withdrawals</p>
                <p className="text-xl font-bold">{stats.withdrawals}</p>
                <p className="text-xs text-muted-foreground">UGX {stats.totalWithdrawn.toLocaleString()}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-blue-100">
                <RotateCcw className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Reversals</p>
                <p className="text-xl font-bold">{stats.reversals}</p>
                <p className="text-xs text-muted-foreground">UGX {stats.totalReversed.toLocaleString()}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs: Transactions + Pending Reversals */}
      <Tabs defaultValue="transactions" className="space-y-4">
        <TabsList>
          <TabsTrigger value="transactions">All Transactions</TabsTrigger>
          <TabsTrigger value="reversals" className="relative">
            Reversal Requests
            {reversalRequests.filter(r => r.status === 'pending').length > 0 && (
              <span className="ml-1.5 inline-flex items-center justify-center h-5 w-5 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold">
                {reversalRequests.filter(r => r.status === 'pending').length}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="transactions" className="space-y-4">
          {/* Filters */}
          <Card>
            <CardContent className="pt-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by name, email, reference..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-[200px]">
                    <Filter className="h-4 w-4 mr-2" />
                    <SelectValue placeholder="Filter type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="WITHDRAWAL">Withdrawals</SelectItem>
                    <SelectItem value="DEPOSIT">Deposits</SelectItem>
                    <SelectItem value="LOYALTY_REWARD">Loyalty Rewards</SelectItem>
                    <SelectItem value="BONUS">Bonuses</SelectItem>
                    <SelectItem value="ADJUSTMENT">Adjustments</SelectItem>
                    <SelectItem value="LOAN_DISBURSEMENT">Loan Disbursements</SelectItem>
                    <SelectItem value="LOAN_REPAYMENT">Loan Repayments</SelectItem>
                    <SelectItem value="LOAN_RECOVERY">Loan Recoveries</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="outline" size="icon" onClick={() => fetchEntries(limit)} disabled={loading}>
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </Button>
                <Button variant="outline" onClick={printTransactions} disabled={filtered.length === 0}>
                  <Printer className="h-4 w-4 mr-2" />
                  Print
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Transactions List */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">All Transactions ({filtered.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {loading && entries.length === 0 ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : filtered.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  No transactions found
                </div>
              ) : (
                <div className="space-y-2">
                  {filtered.map(entry => {
                    const emp = getEmployeeInfo(entry.user_id);
                    const isCredit = entry.amount > 0;
                    const transfer = getTransferDetails(entry);
                    const meta = getMeta(entry);
                    const reversed = meta?.reversed === 'true';
                    const canReverse = isReversible(entry);
                    const labelConfig = ENTRY_LABELS[entry.entry_type] || { label: entry.entry_type, color: 'bg-gray-100 text-gray-800' };

                    return (
                      <div
                        key={entry.id}
                        className={`relative flex items-start gap-3 p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors ${reversed ? 'opacity-60' : ''}`}
                      >
                        <Button variant="ghost" className="absolute inset-0 h-full w-full rounded-lg" onClick={() => setDetailEntry(entry)} aria-label={`View transaction details for ${emp?.name || 'Unknown User'}, ${entry.reference || getDisplayLabel(entry)}`} />
                        <div className={`pointer-events-none relative p-1.5 rounded-full flex-shrink-0 mt-0.5 ${
                          meta?.type === 'wallet_transfer' ? (isCredit ? 'bg-blue-100' : 'bg-orange-100') :
                          meta?.type === 'transfer_reversal' ? 'bg-purple-100' :
                          isCredit ? 'bg-green-100' : 'bg-red-100'
                        }`}>
                          {meta?.type === 'wallet_transfer' ? (
                            <Send className={`h-3.5 w-3.5 ${isCredit ? 'text-blue-600' : 'text-orange-600'}`} />
                          ) : meta?.type === 'transfer_reversal' ? (
                            <RotateCcw className="h-3.5 w-3.5 text-purple-600" />
                          ) : isCredit ? (
                            <ArrowDownLeft className="h-3.5 w-3.5 text-green-600" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5 text-red-600" />
                          )}
                        </div>

                        <div className="pointer-events-none relative flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm">{emp?.name || 'Unknown User'}</span>
                            <span className="text-[10px] text-muted-foreground">{emp?.email || entry.user_id}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${
                              meta?.type === 'wallet_transfer' ? (isCredit ? 'bg-blue-100 text-blue-800' : 'bg-orange-100 text-orange-800') :
                              meta?.type === 'transfer_reversal' ? 'bg-purple-100 text-purple-800' :
                              labelConfig.color
                            }`}>
                              {getDisplayLabel(entry)}
                            </Badge>
                            {transfer && (
                              <span className="text-[10px] text-muted-foreground">
                                {transfer.direction} {transfer.name || transfer.email}
                              </span>
                            )}
                            {reversed && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-destructive/10 text-destructive">
                                REVERSED
                              </Badge>
                            )}
                          </div>
                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            {format(new Date(entry.created_at), 'MMM dd, yyyy · h:mm a')}
                            {entry.reference && <span className="ml-2">Ref: {entry.reference}</span>}
                          </div>
                          {meta?.reason && (
                            <div className="text-[10px] text-muted-foreground mt-0.5">
                              Reason: {meta.reason}
                            </div>
                          )}
                          {meta?.reversal_reason && (
                            <div className="text-[10px] text-destructive mt-0.5">
                              Reversal reason: {meta.reversal_reason}
                            </div>
                          )}
                        </div>

                        <div className="pointer-events-none relative text-right flex-shrink-0">
                          <div className={`text-sm font-semibold ${isCredit ? 'text-green-700' : 'text-red-700'}`}>
                            {isCredit ? '+' : ''}{entry.amount.toLocaleString()}
                          </div>
                          <div className="text-[9px] text-muted-foreground">UGX</div>
                        </div>

                        {canReverse && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="relative z-10 flex-shrink-0 text-xs text-destructive hover:text-destructive"
                            onClick={() => { setReverseModal(entry); setReverseReason(''); }}
                          >
                            <RotateCcw className="h-3.5 w-3.5 mr-1" />
                            Reverse
                          </Button>
                        )}
                      </div>
                    );
                  })}

                  {hasMore && (
                    <Button
                      variant="ghost"
                      className="w-full text-sm"
                      onClick={() => setLimit(prev => prev + 100)}
                      disabled={loading}
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ChevronDown className="h-4 w-4 mr-2" />}
                      Load More
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reversals" className="space-y-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-lg font-semibold">Reversal Requests</h3>
            <Button variant="outline" size="sm" onClick={fetchReversalRequests} disabled={loadingRequests}>
              <RefreshCw className={`h-4 w-4 mr-2 ${loadingRequests ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>

          {loadingRequests ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : reversalRequests.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                No reversal requests found
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {reversalRequests.map(req => (
                <Card key={req.id} className={req.status !== 'pending' ? 'opacity-60' : ''}>
                  <CardContent className="pt-4">
                    <div className="flex items-start gap-4">
                      <div className={`p-2 rounded-full flex-shrink-0 ${
                        req.status === 'pending' ? 'bg-amber-100' :
                        req.status === 'approved' ? 'bg-green-100' :
                        req.status === 'partial' ? 'bg-blue-100' : 'bg-red-100'
                      }`}>
                        {req.status === 'pending' ? (
                          <Clock className="h-4 w-4 text-amber-600" />
                        ) : req.status === 'approved' ? (
                          <CheckCircle className="h-4 w-4 text-green-600" />
                        ) : req.status === 'partial' ? (
                          <AlertTriangle className="h-4 w-4 text-blue-600" />
                        ) : (
                          <XCircle className="h-4 w-4 text-red-600" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium">{req.sender_name || 'Unknown'}</span>
                          <span className="text-xs text-muted-foreground">({req.sender_email})</span>
                          <span className="text-xs">→</span>
                          <span className="font-medium">{req.receiver_name || 'Unknown'}</span>
                          <span className="text-xs text-muted-foreground">({req.receiver_email})</span>
                        </div>
                        <div className="flex items-center gap-3 mt-1">
                          <span className="text-lg font-bold">UGX {req.amount?.toLocaleString()}</span>
                          <Badge variant="outline" className={`text-xs ${
                            req.status === 'pending' ? 'bg-amber-100 text-amber-800' :
                            req.status === 'approved' ? 'bg-green-100 text-green-800' :
                            req.status === 'partial' ? 'bg-blue-100 text-blue-800' :
                            'bg-red-100 text-red-800'
                          }`}>
                            {req.status === 'partial' ? 'Partial' : req.status.charAt(0).toUpperCase() + req.status.slice(1)}
                          </Badge>
                        </div>
                        {req.is_partial && (
                          <div className="text-xs mt-1 p-2 bg-blue-50 dark:bg-blue-950/20 rounded border border-blue-200 dark:border-blue-800">
                            <span className="font-medium">Reversed:</span> UGX {req.reversed_amount?.toLocaleString()} · <span className="font-medium text-amber-600">Pending:</span> UGX {req.pending_remainder?.toLocaleString()}
                          </div>
                        )}
                        <p className="text-sm text-muted-foreground mt-1">
                          <strong>Reason:</strong> {req.reason}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Requested: {format(new Date(req.requested_at), 'MMM dd, yyyy h:mm a')}
                        </p>
                        {req.reviewed_at && (
                          <p className="text-xs text-muted-foreground">
                            Reviewed by {req.reviewed_by} on {format(new Date(req.reviewed_at), 'MMM dd, yyyy h:mm a')}
                            {req.review_notes && ` — ${req.review_notes}`}
                          </p>
                        )}
                      </div>

                      {req.status === 'pending' && (
                        <div className="flex gap-2 flex-shrink-0">
                          <Button
                            size="sm"
                            onClick={() => { setApproveModal(req); setApproveNotes(''); }}
                            disabled={processing}
                            className="bg-green-600 hover:bg-green-700"
                          >
                            {processing ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <CheckCircle className="h-3.5 w-3.5 mr-1" />}
                            Approve
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => { setRejectModal(req); setRejectNotes(''); }}
                            disabled={processing}
                          >
                            <XCircle className="h-3.5 w-3.5 mr-1" />
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={!!detailEntry} onOpenChange={open => !open && setDetailEntry(null)}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-xl max-h-[85dvh] overflow-y-auto rounded-lg">
          <DialogHeader>
            <DialogTitle>Transaction details</DialogTitle>
            <DialogDescription>{detailEntry ? getDisplayLabel(detailEntry) : ''}</DialogDescription>
          </DialogHeader>
          {detailEntry && (() => {
            const employee = getEmployeeInfo(detailEntry.user_id);
            const meta = getMeta(detailEntry);
            const transfer = getTransferDetails(detailEntry);
            const details = [
              ['Account holder', employee?.name || 'Unknown User'],
              ['Email', employee?.email],
              ['Date and time', format(new Date(detailEntry.created_at), 'MMMM dd, yyyy · h:mm:ss a')],
              ['Reference', detailEntry.reference],
              ['Transaction type', getDisplayLabel(detailEntry)],
              ['Source category', detailEntry.source_category?.replace(/_/g, ' ')],
              ['Description', meta?.description],
              ['Reason', meta?.reason],
              ['Payment method', meta?.provider || meta?.payment_method || meta?.channel],
              ['Destination account', meta?.destination_account],
              ['Recipient phone', meta?.destination_phone || meta?.phone],
              ['Recipient', meta?.to_name],
              ['Recipient email', meta?.to_email],
              ['Sender', meta?.from_name],
              ['Sender email', meta?.from_email],
              ['Transfer', transfer ? `${transfer.direction} ${transfer.name || transfer.email || 'Unknown'}` : null],
              ['Initiated by', meta?.initiated_by || meta?.admin_email],
              ['Approved by', meta?.approved_by],
              ['Overdraft portion', meta?.overdraft_portion != null ? `UGX ${Number(meta.overdraft_portion).toLocaleString()}` : null],
              ['Reversed', meta?.reversed === 'true' || meta?.reversed === true ? 'Yes' : null],
              ['Reversal reason', meta?.reversal_reason],
            ].filter(([, value]) => value !== undefined && value !== null && value !== '');
            return <>
              <div className="border-b pb-4">
                <p className="text-sm text-muted-foreground">{detailEntry.amount > 0 ? 'Wallet credit' : 'Wallet debit'}</p>
                <p className={`text-2xl font-semibold break-words ${detailEntry.amount > 0 ? 'text-primary' : 'text-destructive'}`}>
                  {detailEntry.amount > 0 ? '+' : '−'} UGX {Math.abs(detailEntry.amount).toLocaleString()}
                </p>
              </div>
              <dl className="space-y-3 text-sm">
                {details.map(([label, value]) => <div key={String(label)} className="grid grid-cols-1 sm:grid-cols-[9rem_minmax(0,1fr)] gap-1 sm:gap-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 break-words whitespace-pre-wrap">{String(value)}</dd>
                </div>)}
              </dl>
            </>;
          })()}
          <DialogFooter><Button variant="outline" onClick={() => setDetailEntry(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Admin Reverse Transfer Modal */}
      <Dialog open={!!reverseModal} onOpenChange={open => !open && setReverseModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-destructive" />
              Reverse Wallet Transfer
            </DialogTitle>
          </DialogHeader>
          {reverseModal && (() => {
            const meta = getMeta(reverseModal);
            const emp = getEmployeeInfo(reverseModal.user_id);
            return (
              <div className="space-y-4">
                <div className="bg-destructive/5 border border-destructive/20 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                    <span className="font-medium text-sm text-destructive">Admin reversal — no approval needed</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    This will reverse the transfer. If the receiver has insufficient funds, a partial reversal will be applied — only the available balance will be refunded. Both parties will be notified via SMS.
                  </p>
                </div>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Amount:</span>
                    <span className="font-semibold">UGX {Math.abs(reverseModal.amount).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">User:</span>
                    <span>{emp?.name || 'Unknown'} ({emp?.email || reverseModal.user_id})</span>
                  </div>
                  {meta?.to_name && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Sent to:</span>
                      <span>{meta.to_name} ({meta.to_email})</span>
                    </div>
                  )}
                  {meta?.from_name && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Received from:</span>
                      <span>{meta.from_name} ({meta.from_email})</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Date:</span>
                    <span>{format(new Date(reverseModal.created_at), 'MMM dd, yyyy h:mm a')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Reference:</span>
                    <span className="text-[11px] font-mono">{reverseModal.reference}</span>
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium mb-1.5 block">Reason for reversal *</label>
                  <Textarea
                    placeholder="e.g. Employee sent to wrong person by mistake"
                    value={reverseReason}
                    onChange={e => setReverseReason(e.target.value)}
                    rows={3}
                  />
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReverseModal(null)} disabled={reversing}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleReverse}
              disabled={reversing || !reverseReason.trim()}
            >
              {reversing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RotateCcw className="h-4 w-4 mr-2" />}
              Confirm Reversal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Approve Reversal Modal */}
      <Dialog open={!!approveModal} onOpenChange={open => { if (!open && !processing) setApproveModal(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-primary" />
              Approve transfer reversal
            </DialogTitle>
            <DialogDescription>
              Review the saved request before returning money to the sender.
            </DialogDescription>
          </DialogHeader>
          {approveModal && (
            <div className="space-y-4">
              <div className="rounded-lg border bg-muted/40 p-4 text-sm space-y-2">
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Amount</span>
                  <span className="font-semibold">UGX {approveModal.amount?.toLocaleString()}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Refund to</span>
                  <span className="text-right font-medium">{approveModal.sender_name}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Deduct from</span>
                  <span className="text-right font-medium">{approveModal.receiver_name}</span>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                Only the receiver's available balance can be reversed. If it is not enough, the available amount is returned and the remainder is recorded. No money moves when their balance is zero or negative.
              </p>
              <div>
                <label htmlFor="approve-reversal-notes" className="text-sm font-medium mb-1.5 block">Review notes (optional)</label>
                <Textarea
                  id="approve-reversal-notes"
                  placeholder="Add a note for the audit trail"
                  value={approveNotes}
                  onChange={e => setApproveNotes(e.target.value)}
                  maxLength={1000}
                  rows={2}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproveModal(null)} disabled={processing}>Cancel</Button>
            <Button onClick={handleApproveReversal} disabled={processing}>
              {processing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle className="h-4 w-4 mr-2" />}
              Confirm reversal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Reversal Modal */}
      <Dialog open={!!rejectModal} onOpenChange={open => !open && setRejectModal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-destructive" />
              Reject Reversal Request
            </DialogTitle>
          </DialogHeader>
          {rejectModal && (
            <div className="space-y-4">
              <div className="text-sm space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">From:</span>
                  <span>{rejectModal.sender_name} ({rejectModal.sender_email})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount:</span>
                  <span className="font-semibold">UGX {rejectModal.amount?.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Reason:</span>
                  <span>{rejectModal.reason}</span>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium mb-1.5 block">Rejection reason (optional)</label>
                <Textarea
                  placeholder="e.g. Transfer was legitimate, no reversal needed"
                  value={rejectNotes}
                  onChange={e => setRejectNotes(e.target.value)}
                  rows={2}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectModal(null)} disabled={processing}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleRejectReversal} disabled={processing}>
              {processing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <XCircle className="h-4 w-4 mr-2" />}
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

export default SystemTransactions;
