import { csvCell } from '@/lib/safeCsv';
import { useRef } from "react";
import Layout from "@/components/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  Users, 
  Search, 
  Filter,
  Package,
  DollarSign,
  TrendingUp,
  Calendar,
  FileText,
  ArrowLeft,
  Phone,
  MapPin,
  Edit,
  Download,
  Printer,
  Trash2,
  AlertTriangle,
  Loader2
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useState, useEffect, useMemo } from "react";
import { useSuppliers } from "@/hooks/useSuppliers";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { EditSupplierModal } from "@/components/suppliers/EditSupplierModal";
import { MigrateSupplierCodesButton } from "@/components/suppliers/MigrateSupplierCodesButton";
import { useAuth } from "@/contexts/AuthContext";
import StandardPrintHeader from "@/components/print/StandardPrintHeader";
import { useReactToPrint } from "react-to-print";
import { getStandardPrintStyles } from "@/utils/printStyles";
import { FixPendingPaymentsButton } from "@/components/finance/FixPendingPaymentsButton";
import SupplierPerformanceRanking from "@/components/suppliers/SupplierPerformanceRanking";
import PendingSupplierRequests from "@/components/suppliers/PendingSupplierRequests";
import { Trophy, List } from "lucide-react";
import { PackageX } from "lucide-react";
import { DialogDescription } from "@/components/ui/dialog";
import { resolveNeverDeliveredSuppliers, type NeverDeliveredSupplier, type SupplierAliases } from "@/lib/neverDeliveredSuppliers";
import { prepareHtmlPrint, reportPrintError } from "@/lib/documentPrintStamp";
import { printHtmlInFreshWindow } from "@/lib/printInterceptor";

interface SupplierTransaction {
  id: string;
  date: string;
  batch_number: string;
  coffee_type: string;
  kilograms: number;
  bags: number;
  status: string;
  payment_amount?: number;
  payment_status?: string;
}

const Suppliers = () => {
  const { suppliers, loading: suppliersLoading, updateSupplier, refetchSuppliers } = useSuppliers();
  const { toast } = useToast();
  const { isAdmin, hasPermission } = useAuth();
  const canManageSuppliers = isAdmin() || hasPermission('Procurement');
  const printRef = useRef<HTMLDivElement>(null);
  
  const [selectedSupplier, setSelectedSupplier] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [transactions, setTransactions] = useState<SupplierTransaction[]>([]);
  const [loadingTransactions, setLoadingTransactions] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [view, setView] = useState<'list' | 'ranking'>('list');
  
  // Filters
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [coffeeTypeFilter, setCoffeeTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Delete supplier (admins only)
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [checkingDelete, setCheckingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [neverDeliveredOpen, setNeverDeliveredOpen] = useState(false);
  const [neverDeliveredLoading, setNeverDeliveredLoading] = useState(false);
  const [neverDelivered, setNeverDelivered] = useState<NeverDeliveredSupplier[]>([]);

  // Legacy records entered this supplier under a different name.
  const LEGACY_SUPPLIER_ALIASES: SupplierAliases = { Jeremiah: ['Jelema'] };

  const openNeverDelivered = async () => {
    setNeverDeliveredOpen(true);
    setNeverDeliveredLoading(true);
    try {
      const { data, error } = await supabase
        .from('coffee_records')
        .select('supplier_id, supplier_name')
        .limit(200000);
      if (error) throw error;
      setNeverDelivered(resolveNeverDeliveredSuppliers(suppliers as any[], (data || []) as any[], LEGACY_SUPPLIER_ALIASES));
    } catch (e: any) {
      toast({ title: 'Error', description: e?.message || 'Could not load delivery history', variant: 'destructive' });
    } finally {
      setNeverDeliveredLoading(false);
    }
  };

  const escapeListHtml = (value: unknown) =>
    String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' }[ch] || ch));

  const NEVER_DELIVERED_TITLE = 'Suppliers Who Have Never Delivered';

  const printNeverDelivered = async () => {
    try {
      const rows = neverDelivered.map((s, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>${escapeListHtml(s.code)}</td>
          <td>${escapeListHtml(s.name)}</td>
          <td>${escapeListHtml(s.phone || '—')}</td>
          <td>${escapeListHtml(s.origin || '—')}</td>
          <td>${escapeListHtml(s.date_registered || '—')}${s.daysSinceRegistration !== null ? ` (${s.daysSinceRegistration} days ago)` : ''}</td>
        </tr>`).join('');
      const html = `<!DOCTYPE html><html><head><title>${NEVER_DELIVERED_TITLE}</title><style>
        body { font-family: Arial, sans-serif; padding: 20px; }
        h1 { font-size: 20px; margin-bottom: 4px; }
        table { width: 100%; border-collapse: collapse; margin-top: 16px; }
        th, td { border: 1px solid #ddd; padding: 6px 8px; font-size: 11px; text-align: left; }
        th { background-color: #f5f5f5; }
        .count { margin-top: 14px; font-size: 12px; }
      </style></head><body>
        <div style="text-align:center;border-bottom:2px solid #333;padding-bottom:16px;">
          <h1>GREAT AGRO COFFEE</h1>
          <p style="margin:2px 0;font-weight:bold;color:#1a5632;">A Member of YEDA Coffee Company Limited</p>
          <p style="margin:2px 0;">P.O Box 431420, Kasese, Uganda</p>
          <h2 style="margin-top:12px;font-size:16px;">${NEVER_DELIVERED_TITLE.toUpperCase()}</h2>
          <p style="margin:2px 0;">Generated: ${new Date().toLocaleDateString('en-GB')} at ${new Date().toLocaleTimeString('en-GB')}</p>
        </div>
        <table>
          <thead><tr><th>#</th><th>Code</th><th>Supplier Name</th><th>Phone</th><th>Location</th><th>Registered</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <p class="count"><strong>Total suppliers with no delivery on record: ${neverDelivered.length}</strong></p>
      </body></html>`;
      const stamped = await prepareHtmlPrint(html, NEVER_DELIVERED_TITLE);
      printHtmlInFreshWindow(stamped, NEVER_DELIVERED_TITLE);
    } catch (e) {
      reportPrintError(e);
    }
  };

  const downloadNeverDeliveredCsv = () => {
    const header = 'Code,Supplier Name,Phone,Location,Date Registered,Days Since Registration';
    const lines = neverDelivered.map(s =>
      [s.code, s.name, s.phone, s.origin, s.date_registered, s.daysSinceRegistration ?? '']
        .map((v: any) => (typeof v === 'number' ? String(v) : csvCell(v)))
        .join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Suppliers_Never_Delivered_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openDelete = async (supplier: any) => {
    setDeleteTarget(supplier);
    setBlockers([]);
    setCheckingDelete(true);
    try {
      const [deliveries, advances, lots] = await Promise.all([
        supabase.from('coffee_records').select('id', { count: 'exact', head: true }).eq('supplier_id', supplier.id),
        supabase.from('supplier_advances').select('id', { count: 'exact', head: true }).eq('supplier_id', supplier.id),
        supabase.from('finance_coffee_lots').select('id', { count: 'exact', head: true })
          .eq('supplier_id', supplier.id).not('finance_status', 'in', '(PAID,POSTED)'),
      ]);
      const found: string[] = [];
      if ((deliveries.count || 0) > 0) found.push(`${deliveries.count} delivery record(s) on file`);
      if ((advances.count || 0) > 0) found.push(`${advances.count} advance record(s) on file`);
      if ((lots.count || 0) > 0) found.push(`${lots.count} payment(s) still pending`);
      setBlockers(found);
    } catch {
      setBlockers(['Could not verify supplier history — deletion blocked for safety']);
    } finally {
      setCheckingDelete(false);
    }
  };

  const handleDeleteSupplier = async () => {
    if (!deleteTarget || blockers.length > 0) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from('suppliers').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      toast({ title: 'Supplier deleted', description: `${deleteTarget.name} has been removed` });
      if (selectedSupplier?.id === deleteTarget.id) setSelectedSupplier(null);
      setDeleteTarget(null);
      await refetchSuppliers();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message || 'Failed to delete supplier', variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  };


  const handleEditSupplier = async (supplierId: string, updates: { name: string; phone: string; origin: string; bank_name?: string; account_name?: string; account_number?: string; email?: string; alternative_phone?: string }) => {
    if (!isAdmin()) {
      toast({ title: 'Not allowed', description: 'Only admins can edit supplier information.', variant: 'destructive' });
      return;
    }
    console.log('🔧 Editing supplier and reloading transactions...', { 
      supplierId, 
      oldName: selectedSupplier?.name,
      updates 
    });
    
    try {
      await updateSupplier(supplierId, updates);
      
      // Update selected supplier with new data
      if (selectedSupplier?.id === supplierId) {
        const updatedSupplier = { ...selectedSupplier, ...updates };
        console.log('📝 Updated supplier object:', updatedSupplier);
        setSelectedSupplier(updatedSupplier);
        
        // Wait a moment then reload transactions with the updated supplier info
        console.log('⏳ Waiting for database to propagate changes...');
        await new Promise(resolve => setTimeout(resolve, 800));
        
        console.log('🔄 Reloading transactions for updated supplier...');
        await loadSupplierTransactions(supplierId);
        console.log('✅ Supplier updated and transactions reloaded');

        // Send email notification if supplier has email
        if (updates.email) {
          try {
            await supabase.functions.invoke('send-transactional-email', {
              body: {
                templateName: 'supplier-update-notice',
                recipientEmail: updates.email,
                idempotencyKey: `supplier-update-${supplierId}-${Date.now()}`,
                templateData: {
                  supplierName: updates.name,
                  supplierCode: selectedSupplier?.code || '',
                  phone: updates.phone || '',
                  alternativePhone: updates.alternative_phone || '',
                  email: updates.email || '',
                  origin: updates.origin || '',
                  bankName: updates.bank_name || '',
                  accountName: updates.account_name || '',
                  accountNumber: updates.account_number || '',
                  updatedBy: 'Procurement',
                  updatedAt: new Date().toLocaleDateString('en-UG', { day: '2-digit', month: 'short', year: 'numeric' }),
                },
              },
            });
            console.log('📧 Supplier update email sent');
          } catch (emailErr) {
            console.error('Failed to send supplier update email:', emailErr);
          }
        }

        // Send SMS confirmation if supplier has phone
        const phoneToSMS = updates.phone || updates.alternative_phone;
        if (phoneToSMS) {
          try {
            await supabase.functions.invoke('send-sms', {
              body: {
                phone: phoneToSMS,
                message: `Dear ${updates.name}, your profile at Great Pearl Coffee has been updated. Check your email for details or contact procurement.`,
                userName: updates.name,
                messageType: 'supplier_update',
              },
            });
            console.log('📱 Supplier update SMS sent');
          } catch (smsErr) {
            console.error('Failed to send supplier update SMS:', smsErr);
          }
        }
      }
    } catch (error) {
      console.error('❌ Error in handleEditSupplier:', error);
      toast({
        title: "Error",
        description: "Failed to update supplier and reload transactions",
        variant: "destructive"
      });
    }
  };

  // Debug log
  useEffect(() => {
    console.log('📊 Suppliers page - suppliers data:', suppliers);
    console.log('📊 Suppliers page - loading state:', suppliersLoading);
    console.log('📊 Suppliers count:', suppliers?.length);
  }, [suppliers, suppliersLoading]);

  // Load transactions when supplier is selected
  useEffect(() => {
    if (selectedSupplier) {
      loadSupplierTransactions(selectedSupplier.id);
    }
  }, [selectedSupplier]);

  const loadSupplierTransactions = async (supplierId: string) => {
    setLoadingTransactions(true);
    try {
      console.log('🔍 Loading transactions for supplier:', { 
        id: supplierId, 
        name: selectedSupplier?.name,
        code: selectedSupplier?.code 
      });
      const cutoffDate = '2025-10-01';
      
      // Get ALL coffee records from Supabase and log them for debugging
      const { data: allSupabaseCoffee, error: supabaseError } = await supabase
        .from('coffee_records')
        .select('*')
        .gte('date', cutoffDate)
        .order('date', { ascending: false });

      if (supabaseError) {
        console.error('❌ Supabase error:', supabaseError);
      } else {
        console.log('📊 Total Supabase records from Oct 1st:', allSupabaseCoffee?.length || 0);
        // Log first few records to see structure
        if (allSupabaseCoffee && allSupabaseCoffee.length > 0) {
          console.log('📋 Sample record:', allSupabaseCoffee[0]);
          console.log('📋 All supplier_ids found:', [...new Set(allSupabaseCoffee.map(r => r.supplier_id))]);
          console.log('📋 All supplier_names found:', [...new Set(allSupabaseCoffee.map(r => r.supplier_name))]);
        }
      }
      
      // Filter by supplier_id first, then fallback to name matching
      const supabaseRecords = (allSupabaseCoffee || []).filter(record => {
        // Primary: match by supplier_id (most reliable)
        if (record.supplier_id && record.supplier_id === supplierId) {
          return true;
        }
        // Fallback: match by supplier_name (strip legacy suffixes like "(GPC 00373)")
        const cleanRecordName = (record.supplier_name || '').replace(/\s*\((?:SUP\d+|GPC\s*\d+)\)\s*$/i, '').trim();
        const matches = cleanRecordName === selectedSupplier?.name || 
                       record.supplier_name === selectedSupplier?.name ||
                       (selectedSupplier?.name === 'Jeremiah' && cleanRecordName === 'Jelema');
        return matches;
      });
      
      console.log('✅ Supabase records for ' + selectedSupplier?.name + ':', supabaseRecords.length);
      if (supabaseRecords.length > 0) {
        console.log('📦 Sample matched record:', supabaseRecords[0]);
      }

      // Use only Supabase records (Firebase has been migrated)
      const allCoffeeRecords = supabaseRecords;
      
      // Remove duplicates based on batch_number
      const uniqueRecords = allCoffeeRecords.filter((record, index, self) =>
        index === self.findIndex((r) => r.batch_number === record.batch_number)
      );
      
      console.log('📊 Total unique coffee records for this supplier:', uniqueRecords.length);
      if (uniqueRecords.length > 0) {
        console.log('Sample record:', uniqueRecords[0]);
      }

      // Get payment records for this supplier (linked via supplier_id + lot_id → coffee_records.id)
      const { data: supabasePayments, error: paymentsError } = await supabase
        .from('supplier_payments')
        .select('id, lot_id, supplier_id, status, amount_paid_ugx, created_at')
        .eq('supplier_id', supplierId);

      if (paymentsError) {
        console.error('❌ Error loading supplier_payments:', paymentsError);
      }
      console.log(`💰 Found ${supabasePayments?.length || 0} payment records for supplier`);

      const allPayments = (supabasePayments || []) as any[];

      // Aggregate payments per coffee record (lot_id) — supports multiple/partial payments per lot
      const paymentsByLot = new Map<string, { amount: number; status: string }>();
      allPayments.forEach((p: any) => {
        if (!p.lot_id) return;
        const existing = paymentsByLot.get(p.lot_id);
        const amount = Number(p.amount_paid_ugx || 0);
        if (existing) {
          existing.amount += amount;
          // POSTED outranks PENDING for display
          if (p.status === 'POSTED') existing.status = 'POSTED';
        } else {
          paymentsByLot.set(p.lot_id, { amount, status: p.status });
        }
      });

      // Fallback: finance lots hold the actual payment outcome for most batches
      const recordIds = uniqueRecords.map((r: any) => r.id);
      const financeByRecord = new Map<string, { amount: number; status: string }>();
      if (recordIds.length > 0) {
        const { data: lots, error: lotsError } = await supabase
          .from('finance_coffee_lots')
          .select('coffee_record_id, finance_status, total_amount_ugx')
          .in('coffee_record_id', recordIds);
        if (lotsError) {
          console.error('❌ Error loading finance_coffee_lots:', lotsError);
        }
        (lots || []).forEach((l: any) => {
          if (!l.coffee_record_id) return;
          // Only count lots that have actually been paid out — READY_FOR_FINANCE /
          // APPROVED_FOR_PAYMENT etc. are unpaid and must not inflate the totals.
          if (l.finance_status !== 'PAID' && l.finance_status !== 'POSTED') return;
          const prev = financeByRecord.get(l.coffee_record_id);
          const amount = Number(l.total_amount_ugx || 0) + (prev?.amount || 0);
          const status = prev?.status === 'PAID' ? 'PAID' : l.finance_status;
          financeByRecord.set(l.coffee_record_id, { amount, status });
        });
      }

      // Merge the data
      const transactionsData: SupplierTransaction[] = (uniqueRecords.map(record => {
        const payment = paymentsByLot.get(record.id) || financeByRecord.get(record.id);
        return {
          id: record.id,
          date: record.date,
          batch_number: record.batch_number,
          coffee_type: record.coffee_type,
          kilograms: record.kilograms,
          bags: record.bags,
          status: record.status,
          payment_amount: payment?.amount,
          payment_status: payment?.status,
        };
      })! as any);


      // Sort by date descending (latest first)
      transactionsData.sort((a, b) => {
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      });

      console.log(`✅ Loaded ${transactionsData.length} transactions for supplier ${supplierId}`);
      setTransactions(transactionsData);
    } catch (error) {
      console.error('Error loading supplier transactions:', error);
      toast({
        title: "Error",
        description: "Failed to load supplier transactions",
        variant: "destructive"
      });
    } finally {
      setLoadingTransactions(false);
    }
  };

  // Filter suppliers by search query
  const filteredSuppliers = useMemo(() => {
    if (!searchQuery) return suppliers;
    
    return suppliers.filter(supplier => 
      supplier.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      supplier.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      supplier.origin.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [suppliers, searchQuery]);

  // Filter transactions
  const filteredTransactions = useMemo(() => {
    let filtered = transactions;

    // Date filter
    if (dateFrom) {
      filtered = filtered.filter(t => t.date >= dateFrom);
    }
    if (dateTo) {
      filtered = filtered.filter(t => t.date <= dateTo);
    }

    // Coffee type filter
    if (coffeeTypeFilter !== "all") {
      filtered = filtered.filter(t => t.coffee_type.toLowerCase().includes(coffeeTypeFilter.toLowerCase()));
    }

    // Status filter
    if (statusFilter !== "all") {
      filtered = filtered.filter(t => t.status === statusFilter);
    }

    return filtered.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions, dateFrom, dateTo, coffeeTypeFilter, statusFilter]);

  // Calculate statistics for selected supplier
  const supplierStats = useMemo(() => {
    if (!selectedSupplier || filteredTransactions.length === 0) {
      return {
        totalKilograms: 0,
        totalBags: 0,
        totalTransactions: 0,
        totalPayments: 0,
        pendingPayments: 0
      };
    }

    return {
      totalKilograms: filteredTransactions.reduce((sum, t) => sum + t.kilograms, 0),
      totalBags: filteredTransactions.reduce((sum, t) => sum + t.bags, 0),
      totalTransactions: filteredTransactions.length,
      totalPayments: filteredTransactions.reduce((sum, t) => sum + (t.payment_amount || 0), 0),
      pendingPayments: filteredTransactions.filter(t => t.payment_status === 'Pending').length
    };
  }, [selectedSupplier, filteredTransactions]);

  const getStatusBadge = (status: string) => {
    const variants: Record<string, any> = {
      'pending': 'secondary',
      'assessed': 'default',
      'paid': 'default',
      'rejected': 'destructive',
      'submitted_to_finance': 'default'
    };
    
    const labels: Record<string, string> = {
      'pending': 'Pending',
      'assessed': 'Assessed',
      'paid': 'Paid',
      'rejected': 'Rejected',
      'submitted_to_finance': 'Submitted to Finance'
    };

    return (
      <Badge variant={variants[status] || 'secondary'}>
        {labels[status] || status}
      </Badge>
    );
  };

  const getPaymentStatusBadge = (status?: string) => {
    if (!status) return <Badge variant="secondary">No Payment</Badge>;
    
    const label = status === 'POSTED' || status === 'PAID' ? 'Paid' : status;
    const variants: Record<string, any> = {
      'Pending': 'secondary',
      'PENDING': 'secondary',
      'Paid': 'default',
      'completed': 'default'
    };

    return <Badge variant={variants[label] || 'secondary'}>{label}</Badge>;

  };

  const handlePrintSuppliersList = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Suppliers_List_${new Date().toISOString().split('T')[0]}`,
    onAfterPrint: () => {
      toast({
        title: "Success",
        description: "Suppliers list downloaded successfully"
      });
    }
  });

  const handlePrintSupplierStatement = () => {
    const formatCurrency = (amount: number) => {
      return new Intl.NumberFormat('en-UG', {
        style: 'currency',
        currency: 'UGX',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
      }).format(amount);
    };

    const dateRangeText = dateFrom || dateTo 
      ? `From ${dateFrom || 'Beginning'} to ${dateTo || 'Present'}`
      : 'All Transactions';

    const printWindow = window.open('', '', 'width=1200,height=800');
    if (!printWindow) return;

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Supplier Statement - ${selectedSupplier.name}</title>
          <style>
            ${getStandardPrintStyles()}
            body { font-family: Arial, sans-serif; padding: 20px; }
            .supplier-info { margin: 20px 0; padding: 15px; background: #f9f9f9; border-left: 4px solid #333; }
            .supplier-info h3 { margin: 0 0 10px 0; font-size: 18px; }
            .supplier-info p { margin: 5px 0; }
            .summary-section { margin: 20px 0; padding: 15px; background: #f0f0f0; }
            .summary-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; }
            .summary-item { padding: 10px; background: white; border-radius: 4px; }
            .summary-item label { font-weight: bold; display: block; margin-bottom: 5px; }
            .summary-item value { font-size: 18px; color: #333; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 11px; }
            th { background-color: #f5f5f5; font-weight: bold; }
            .text-right { text-align: right; }
            .filter-info { margin: 15px 0; padding: 10px; background: #e8f5e9; border-radius: 4px; }
            @media print {
              body { padding: 10px; }
            }
          </style>
        </head>
        <body>
          <div style="text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 20px;">
            <img src="/lovable-uploads/great-agro-coffee-logo.png" alt="Logo" style="height: 60px; margin-bottom: 10px;" />
            <h1 style="margin: 10px 0; font-size: 22px;">GREAT AGRO COFFEE</h1>
            <p style="margin: 5px 0; font-weight: bold; color: #1a5632;">A Member of YEDA Coffee Company Limited</p>
            <p style="margin: 5px 0;">P.O Box 431420, Kasese, Uganda</p>
            <p style="margin: 5px 0;">+256 393 001 626 / +256 393 101 103</p>
            <p style="margin: 5px 0;">www.greatagrocoffee.com | info@greatpearlcoffee.com</p>
            <h2 style="margin-top: 15px; font-size: 18px;">SUPPLIER STATEMENT</h2>
            <p>Generated: ${new Date().toLocaleDateString('en-GB')} at ${new Date().toLocaleTimeString('en-GB')}</p>
          </div>

          <div class="supplier-info">
            <h3>Supplier Information</h3>
            <p><strong>Name:</strong> ${selectedSupplier.name}</p>
            <p><strong>Code:</strong> ${selectedSupplier.code}</p>
            <p><strong>Phone:</strong> ${selectedSupplier.phone || 'N/A'}</p>
            <p><strong>Origin:</strong> ${selectedSupplier.origin}</p>
          </div>

          <div class="filter-info">
            <strong>Filter Applied:</strong> ${dateRangeText}
            ${coffeeTypeFilter !== 'all' ? ` | Coffee Type: ${coffeeTypeFilter}` : ''}
            ${statusFilter !== 'all' ? ` | Status: ${statusFilter}` : ''}
          </div>

          <div class="summary-section">
            <h3 style="margin: 0 0 15px 0;">Summary</h3>
            <div class="summary-grid">
              <div class="summary-item">
                <label>Total Kilograms:</label>
                <value>${supplierStats.totalKilograms.toLocaleString()} kg</value>
              </div>
              <div class="summary-item">
                <label>Total Bags:</label>
                <value>${supplierStats.totalBags.toLocaleString()}</value>
              </div>
              <div class="summary-item">
                <label>Total Transactions:</label>
                <value>${supplierStats.totalTransactions}</value>
              </div>
              <div class="summary-item">
                <label>Total Payments:</label>
                <value>${formatCurrency(supplierStats.totalPayments)}</value>
              </div>
            </div>
          </div>

          <h3 style="margin: 20px 0 10px 0;">Transaction History</h3>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Batch Number</th>
                <th>Coffee Type</th>
                <th class="text-right">Kilograms</th>
                <th class="text-right">Bags</th>
                <th>Status</th>
                <th class="text-right">Payment Amount</th>
                <th>Payment Status</th>
              </tr>
            </thead>
            <tbody>
              ${filteredTransactions.map(t => `
                <tr>
                  <td>${new Date(t.date).toLocaleDateString('en-GB')}</td>
                  <td>${t.batch_number}</td>
                  <td>${t.coffee_type}</td>
                  <td class="text-right">${t.kilograms.toLocaleString()}</td>
                  <td class="text-right">${t.bags}</td>
                  <td>${t.status}</td>
                  <td class="text-right">${t.payment_amount ? formatCurrency(t.payment_amount) : '-'}</td>
                  <td>${t.payment_status || 'No Payment'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd;">
            <p style="text-align: center; color: #666; font-size: 11px;">
              This is a computer-generated statement and does not require a signature.
            </p>
          </div>
        </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 250);
  };

  if (suppliersLoading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-screen">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading suppliers...</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <style>{getStandardPrintStyles()}</style>
      
      {/* Hidden print content */}
      <div className="hidden print:block" ref={printRef}>
        <StandardPrintHeader
          title="SUPPLIERS LIST"
          subtitle="Complete Supplier Directory"
          includeDate={true}
        />
        
        <div className="mt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="font-bold">Code</TableHead>
                <TableHead className="font-bold">Supplier Name</TableHead>
                <TableHead className="font-bold">Phone Number</TableHead>
                <TableHead className="font-bold">Location</TableHead>
                <TableHead className="font-bold">Bank Name</TableHead>
                <TableHead className="font-bold">Account Name</TableHead>
                <TableHead className="font-bold">Account Number</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {suppliers.map((supplier) => (
                <TableRow key={supplier.id}>
                  <TableCell>{supplier.code}</TableCell>
                  <TableCell>{supplier.name}</TableCell>
                  <TableCell>{supplier.phone || "—"}</TableCell>
                  <TableCell>{supplier.origin}</TableCell>
                  <TableCell>{supplier.bank_name || "—"}</TableCell>
                  <TableCell>{supplier.account_name || "—"}</TableCell>
                  <TableCell>{supplier.account_number || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          
          <div className="mt-6 text-sm text-gray-600">
            <p>Total Suppliers: {suppliers.length}</p>
            <p>Generated on: {new Date().toLocaleDateString("en-GB")} at {new Date().toLocaleTimeString("en-GB")}</p>
          </div>
        </div>
      </div>

      <div className="container mx-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Suppliers Management</h1>
            <p className="text-muted-foreground mt-1">
              View and manage supplier information and transactions
            </p>
          </div>
          <div className="flex gap-2">
            {!selectedSupplier && (
              <>
                <Button variant="outline" onClick={openNeverDelivered}>
                  <PackageX className="h-4 w-4 mr-2" />
                  Never delivered
                </Button>
                <Button variant={view === 'ranking' ? 'default' : 'outline'} onClick={() => setView(view === 'ranking' ? 'list' : 'ranking')}>
                  {view === 'ranking' ? <><List className="h-4 w-4 mr-2" /> Supplier List</> : <><Trophy className="h-4 w-4 mr-2" /> Performance Ranking</>}
                </Button>
              </>
            )}
            {!selectedSupplier && canManageSuppliers && suppliers.length > 0 && (
              <>
                <MigrateSupplierCodesButton onComplete={refetchSuppliers} />
                <FixPendingPaymentsButton />
                <Button variant="outline" onClick={handlePrintSuppliersList}>
                  <Printer className="h-4 w-4 mr-2" />
                  Print List
                </Button>
              </>
            )}
            {selectedSupplier && (
              <>
                {canManageSuppliers && (
                  <Button 
                    variant="outline" 
                    onClick={handlePrintSupplierStatement}
                    disabled={filteredTransactions.length === 0}
                  >
                    <Printer className="h-4 w-4 mr-2" />
                    Print Statement
                  </Button>
                )}
                <Button variant="outline" onClick={() => setSelectedSupplier(null)}>
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to List
                </Button>
              </>
            )}
          </div>
        </div>

        {/* List View */}
        {!selectedSupplier && view === 'ranking' && (
          <SupplierPerformanceRanking />
        )}

        {/* Never-delivered suppliers */}
        <Dialog open={neverDeliveredOpen} onOpenChange={setNeverDeliveredOpen}>
          <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden flex flex-col">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <PackageX className="h-5 w-5" /> Suppliers who have never delivered
              </DialogTitle>
              <DialogDescription>
                Registered suppliers with no coffee delivery on record, longest-waiting first.
              </DialogDescription>
            </DialogHeader>
            <div className="flex-1 overflow-y-auto min-h-0">
              {neverDeliveredLoading ? (
                <div className="flex items-center justify-center py-10 gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Checking delivery history…
                </div>
              ) : neverDelivered.length === 0 ? (
                <p className="text-center text-muted-foreground py-10">Every registered supplier has at least one delivery.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Supplier Name</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead>Registered</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {neverDelivered.map((s, i) => (
                      <TableRow key={s.id}>
                        <TableCell>{i + 1}</TableCell>
                        <TableCell>{s.code || '—'}</TableCell>
                        <TableCell>{s.name}</TableCell>
                        <TableCell>{s.phone || '—'}</TableCell>
                        <TableCell>{s.origin || '—'}</TableCell>
                        <TableCell>
                          {s.date_registered || '—'}
                          {s.daysSinceRegistration !== null && (
                            <span className="text-muted-foreground"> ({s.daysSinceRegistration} days ago)</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
            <div className="flex items-center justify-between pt-3 border-t">
              <span className="text-sm text-muted-foreground">
                {neverDeliveredLoading ? 'Loading…' : `${neverDelivered.length} supplier(s) with no delivery on record`}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" onClick={downloadNeverDeliveredCsv} disabled={neverDeliveredLoading || neverDelivered.length === 0}>
                  <Download className="h-4 w-4 mr-2" /> Download CSV
                </Button>
                <Button onClick={printNeverDelivered} disabled={neverDeliveredLoading || neverDelivered.length === 0}>
                  <Printer className="h-4 w-4 mr-2" /> Print list
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {!selectedSupplier && view === 'list' && canManageSuppliers && (
          <PendingSupplierRequests />
        )}

        {!selectedSupplier && view === 'list' && (
          <div className="space-y-4">
            {/* Search */}
            <Card>
              <CardHeader>
                <CardTitle>Search Suppliers</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search by name, code, or location..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Suppliers List */}
            <Card>
              <CardHeader>
                <CardTitle>All Suppliers ({filteredSuppliers.length})</CardTitle>
                <CardDescription>Click on a supplier to view detailed information</CardDescription>
              </CardHeader>
              <CardContent>
                {filteredSuppliers.length === 0 ? (
                  <div className="text-center py-12">
                    <Users className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-semibold mb-2">No Suppliers Found</h3>
                    <p className="text-muted-foreground">
                      {searchQuery ? "Try adjusting your search criteria" : "No suppliers registered yet"}
                    </p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Code</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Date Registered</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredSuppliers.map((supplier) => (
                        <TableRow key={supplier.id}>
                          <TableCell className="font-mono font-medium">{supplier.code}</TableCell>
                          <TableCell className="font-medium">{supplier.name}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <MapPin className="h-4 w-4 text-muted-foreground" />
                              {supplier.origin}
                            </div>
                          </TableCell>
                          <TableCell>
                            {supplier.phone ? (
                              <div className="flex items-center gap-1">
                                <Phone className="h-4 w-4 text-muted-foreground" />
                                {supplier.phone}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>{supplier.date_registered}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                onClick={() => setSelectedSupplier(supplier)}
                              >
                                View Details
                              </Button>
                              {isAdmin() && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-destructive hover:text-destructive"
                                  onClick={() => openDelete(supplier)}
                                  title="Delete supplier"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Detail View */}
        {selectedSupplier && (
          <div className="space-y-4">
            {/* Supplier Info */}
            <Card>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-2xl">{selectedSupplier.name}</CardTitle>
                    <CardDescription className="mt-1">
                      <span className="font-mono">{selectedSupplier.code}</span>
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    {isAdmin() && (
                      <Button variant="outline" onClick={() => setEditModalOpen(true)}>
                        <Edit className="h-4 w-4 mr-2" />
                        Edit Info
                      </Button>
                    )}
                    <Badge variant="outline" className="text-lg px-3 py-1">
                      Supplier
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="flex items-center gap-3">
                    <MapPin className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Location</p>
                      <p className="font-medium">{selectedSupplier.origin}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Phone className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Phone</p>
                      <p className="font-medium">{selectedSupplier.phone || '—'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Phone className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Alt. Phone</p>
                      <p className="font-medium">{selectedSupplier.alternative_phone || '—'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Calendar className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Registered</p>
                      <p className="font-medium">{selectedSupplier.date_registered}</p>
                    </div>
                  </div>
                </div>
                {selectedSupplier.email && (
                  <div className="mt-3 flex items-center gap-3">
                    <FileText className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Email</p>
                      <p className="font-medium">{selectedSupplier.email}</p>
                    </div>
                  </div>
                )}
                <div className="mt-4 pt-4 border-t">
                  <h4 className="text-sm font-semibold text-muted-foreground mb-3">Bank Details</h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">Bank Name</p>
                      <p className="font-medium">{selectedSupplier.bank_name || <span className="text-destructive text-sm">Not set</span>}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Account Name</p>
                      <p className="font-medium">{selectedSupplier.account_name || <span className="text-destructive text-sm">Not set</span>}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Account Number</p>
                      <p className="font-medium">{selectedSupplier.account_number || <span className="text-destructive text-sm">Not set</span>}</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Statistics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Total Kilograms
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" />
                    <p className="text-2xl font-bold">{supplierStats.totalKilograms.toLocaleString()}</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Total Bags
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" />
                    <p className="text-2xl font-bold">{supplierStats.totalBags.toLocaleString()}</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Transactions
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    <p className="text-2xl font-bold">{supplierStats.totalTransactions}</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Total Payments
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4 text-green-600" />
                    <p className="text-2xl font-bold">UGX {supplierStats.totalPayments.toLocaleString()}</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Pending Payments
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-orange-600" />
                    <p className="text-2xl font-bold">{supplierStats.pendingPayments}</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Filters */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Filter className="h-5 w-5" />
                  Transaction Filters
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <Label htmlFor="dateFrom">Date From</Label>
                    <Input
                      id="dateFrom"
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="dateTo">Date To</Label>
                    <Input
                      id="dateTo"
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="coffeeType">Coffee Type</Label>
                    <Select value={coffeeTypeFilter} onValueChange={setCoffeeTypeFilter}>
                      <SelectTrigger id="coffeeType">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Types</SelectItem>
                        <SelectItem value="arabica">Arabica</SelectItem>
                        <SelectItem value="robusta">Robusta</SelectItem>
                        <SelectItem value="drugar">Drugar</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="status">Status</Label>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger id="status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="assessed">Assessed</SelectItem>
                        <SelectItem value="paid">Paid</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {(dateFrom || dateTo || coffeeTypeFilter !== "all" || statusFilter !== "all") && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4"
                    onClick={() => {
                      setDateFrom("");
                      setDateTo("");
                      setCoffeeTypeFilter("all");
                      setStatusFilter("all");
                    }}
                  >
                    Clear Filters
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Transactions Table */}
            <Card>
              <CardHeader>
                <CardTitle>Transaction History ({filteredTransactions.length})</CardTitle>
                <CardDescription>All coffee deliveries from this supplier</CardDescription>
              </CardHeader>
              <CardContent>
                {loadingTransactions ? (
                  <div className="text-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                    <p className="text-muted-foreground">Loading transactions...</p>
                  </div>
                ) : filteredTransactions.length === 0 ? (
                  <div className="text-center py-12">
                    <FileText className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-semibold mb-2">No Transactions Found</h3>
                    <p className="text-muted-foreground">
                      {dateFrom || dateTo || coffeeTypeFilter !== "all" || statusFilter !== "all"
                        ? "Try adjusting your filters"
                        : "No transactions recorded yet"}
                    </p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Batch Number</TableHead>
                        <TableHead>Coffee Type</TableHead>
                        <TableHead>Kilograms</TableHead>
                        <TableHead>Bags</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Payment Amount</TableHead>
                        <TableHead>Payment Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredTransactions.map((transaction) => (
                        <TableRow key={transaction.id}>
                          <TableCell>{transaction.date}</TableCell>
                          <TableCell className="font-mono">{transaction.batch_number}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{transaction.coffee_type}</Badge>
                          </TableCell>
                          <TableCell>{transaction.kilograms.toLocaleString()} kg</TableCell>
                          <TableCell>{transaction.bags}</TableCell>
                          <TableCell>{getStatusBadge(transaction.status)}</TableCell>
                          <TableCell>
                            {transaction.payment_amount ? (
                              <span className="font-medium">
                                UGX {transaction.payment_amount.toLocaleString()}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>{getPaymentStatusBadge(transaction.payment_status)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Edit Supplier Modal */}
      <EditSupplierModal
        supplier={selectedSupplier}
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        onSave={handleEditSupplier}
      />

      {/* Delete Supplier Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={() => { if (!deleting) setDeleteTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-destructive" />Delete Supplier — {deleteTarget?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {checkingDelete ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />Checking supplier history...
              </div>
            ) : blockers.length > 0 ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-2">
                <p className="flex items-center gap-2 text-sm font-medium text-destructive">
                  <AlertTriangle className="h-4 w-4" />This supplier cannot be deleted
                </p>
                <ul className="list-disc pl-5 text-sm text-muted-foreground">
                  {blockers.map((b, i) => <li key={i}>{b}</li>)}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No deliveries, advances or pending payments found. This supplier can be permanently removed. This cannot be undone.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</Button>
              <Button variant="destructive" onClick={handleDeleteSupplier} disabled={checkingDelete || deleting || blockers.length > 0}>
                {deleting ? 'Deleting...' : 'Delete Supplier'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

export default Suppliers;
