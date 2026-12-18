import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Eye, Download, FileText, Truck, Calendar, Pencil, QrCode, Trash2 } from 'lucide-react';
import { DeletionRequestModal } from '@/components/admin/DeletionRequestModal';
import { format } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import EditDispatchReportModal from './EditDispatchReportModal';
import { supabase } from '@/integrations/supabase/client';
import { openDispatchAttachment } from '@/utils/dispatchAttachments';
import { printDispatchAnalysis } from '@/utils/dispatchAnalysisPrint';
import { Printer } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { toast as sonnerToast } from 'sonner';

const openAttachmentWithFeedback = async (url?: string | null) => {
  const ok = await openDispatchAttachment(url);
  if (!ok) sonnerToast.error('Could not open this attachment. The file may have been moved or removed.');
};

interface TruckData {
  truck_number: string;
  total_bags_loaded: number;
  total_weight_store: number;
  traceability_confirmed: boolean;
  lot_batch_references: string;
  quality_report_attached: boolean;
}

interface BuyerVerification {
  truck_number: number;
  buyer_bags_count: number;
  buyer_weight: number;
  store_weight: number;
  difference: number;
}

interface DispatchReport {
  id: string;
  created_at: string;
  created_by: string;
  created_by_name: string;
  dispatch_date: string;
  dispatch_location: string;
  coffee_type: string;
  destination_buyer: string;
  dispatch_supervisor: string;
  vehicle_registrations: string;
  trucks: TruckData[];
  buyer_verification: BuyerVerification[];
  quality_checked_by_buyer: boolean;
  buyer_quality_remarks: string;
  bags_deducted: number;
  deduction_reasons: string[];
  total_deducted_weight: number;
  remarks: string;
  attachment_url: string | null;
  attachment_name: string | null;
  weighbridge_tickets: any[] | null;
  status: string;
  dispatch_analysis_id?: string | null;
}

interface EUDRDispatchReportsListProps {
  reports: DispatchReport[];
  showAll?: boolean;
  onRefresh?: () => void;
}

const EUDRDispatchReportsList = ({ reports, showAll = false, onRefresh }: EUDRDispatchReportsListProps) => {
  const displayReports = showAll ? reports : reports.slice(0, 5);
  const { hasPermission, employee } = useAuth();
  const isAdmin = hasPermission('Administrator') || hasPermission('Managing Director') || employee?.role === 'Administrator' || employee?.role === 'Managing Director';
  const [editingReport, setEditingReport] = useState<DispatchReport | null>(null);
  const [deletingReport, setDeletingReport] = useState<DispatchReport | null>(null);

  if (reports.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>No dispatch comparison reports yet</p>
        </CardContent>
      </Card>
    );
  }

  const getTotalWeight = (trucks: TruckData[]) => {
    return trucks.reduce((sum, t) => sum + (t.total_weight_store || 0), 0);
  };

  const getTotalDifference = (verification: BuyerVerification[]) => {
    return verification.reduce((sum, v) => sum + (v.difference || 0), 0);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Truck className="h-5 w-5" />
          {showAll ? 'All Dispatch Comparison Reports' : 'Recent Dispatch Reports'}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Buyer</TableHead>
              <TableHead>Coffee Type</TableHead>
              <TableHead>Trucks</TableHead>
              <TableHead>Total Weight</TableHead>
              <TableHead>Difference</TableHead>
              <TableHead>Submitted By</TableHead>
              <TableHead>Quality Analysis</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayReports.map((report) => {
              const trucks = Array.isArray(report.trucks) ? report.trucks : [];
              const verification = Array.isArray(report.buyer_verification) ? report.buyer_verification : [];
              const totalWeight = getTotalWeight(trucks);
              const totalDiff = getTotalDifference(verification);
              
              return (
                <TableRow key={report.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      {format(new Date(report.dispatch_date), 'dd MMM yyyy')}
                    </div>
                  </TableCell>
                  <TableCell>{report.dispatch_location}</TableCell>
                  <TableCell>{report.destination_buyer}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{report.coffee_type}</Badge>
                  </TableCell>
                  <TableCell>{trucks.length}</TableCell>
                  <TableCell>{totalWeight.toLocaleString()} kg</TableCell>
                  <TableCell className={totalDiff !== 0 ? (totalDiff > 0 ? 'text-green-600' : 'text-destructive') : ''}>
                    {totalDiff > 0 ? '+' : ''}{totalDiff.toFixed(1)} kg
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{report.created_by_name}</TableCell>
                  <TableCell>
                    <DispatchAnalysisLink analysisId={report.dispatch_analysis_id!} />
                  </TableCell>
                  <TableCell>
                     <div className="flex items-center gap-2">
                       <Dialog>
                         <DialogTrigger asChild>
                           <Button variant="ghost" size="sm">
                             <Eye className="h-4 w-4" />
                           </Button>
                         </DialogTrigger>
                         <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                           <DialogHeader>
                             <DialogTitle>Dispatch Comparison Report Details</DialogTitle>
                           </DialogHeader>
                           <DispatchReportDetail report={report} />
                         </DialogContent>
                       </Dialog>
                       
                       {isAdmin && (
                         <Button variant="ghost" size="sm" onClick={() => setEditingReport(report)}>
                           <Pencil className="h-4 w-4" />
                         </Button>
                       )}

                       <Button variant="ghost" size="sm" title="Request deletion (admin approval)" onClick={() => setDeletingReport(report)}>
                         <Trash2 className="h-4 w-4 text-destructive" />
                       </Button>

                       {report.attachment_url && (
                         <Button
                           variant="ghost"
                           size="sm"
                           onClick={() => void openAttachmentWithFeedback(report.attachment_url)}
                         >
                           <Download className="h-4 w-4" />
                         </Button>
                       )}
                       {report.weighbridge_tickets && (report.weighbridge_tickets as any[]).length > 0 && (
                         <Badge variant="outline" className="text-xs gap-1">
                           <QrCode className="h-3 w-3" />
                           {(report.weighbridge_tickets as any[]).length}
                         </Badge>
                       )}
                     </div>
                   </TableCell>
                 </TableRow>
               );
             })}
           </TableBody>
         </Table>

         {deletingReport && (
           <DeletionRequestModal
             isOpen={!!deletingReport}
             onClose={() => setDeletingReport(null)}
             onSuccess={() => onRefresh?.()}
             recordData={deletingReport}
             tableName="eudr_dispatch_reports"
             recordSummary={`Dispatch report ${format(new Date(deletingReport.dispatch_date), 'dd MMM yyyy')} — ${deletingReport.destination_buyer} (${deletingReport.coffee_type})`}
           />
         )}

         {editingReport && (
           <EditDispatchReportModal
             open={!!editingReport}
             onClose={() => setEditingReport(null)}
             report={editingReport}
             onUpdated={() => onRefresh?.()}
           />
         )}
       </CardContent>
     </Card>
   );
 };

const DispatchAnalysisLink = ({ analysisId }: { analysisId?: string | null }) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  if (!analysisId) return <span className="text-xs text-muted-foreground">Not linked</span>;

  const loadAndPrint = async () => {
    setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('quality_dispatch_analyses')
        .select('*')
        .eq('id', analysisId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Analysis not found');
      printDispatchAnalysis(data);
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button variant="outline" size="sm" className="gap-1 h-7 text-xs" onClick={loadAndPrint} disabled={loading}>
      <Printer className="h-3 w-3" /> Analysis
    </Button>
  );
};

const DispatchReportDetail = ({ report }: { report: DispatchReport }) => {
  const trucks = Array.isArray(report.trucks) ? report.trucks : [];
  const verification = Array.isArray(report.buyer_verification) ? report.buyer_verification : [];
  const deductionReasons = Array.isArray(report.deduction_reasons) ? report.deduction_reasons : [];

  return (
    <div className="space-y-6">
      {/* Section A */}
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm">A. Dispatch Information</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">Date:</span>{' '}
            {format(new Date(report.dispatch_date), 'dd MMMM yyyy')}
          </div>
          <div>
            <span className="text-muted-foreground">Location:</span>{' '}
            {report.dispatch_location}
          </div>
          <div>
            <span className="text-muted-foreground">Coffee Type:</span>{' '}
            {report.coffee_type}
          </div>
          <div>
            <span className="text-muted-foreground">Buyer:</span>{' '}
            {report.destination_buyer}
          </div>
          <div>
            <span className="text-muted-foreground">Supervisor:</span>{' '}
            {report.dispatch_supervisor || 'N/A'}
          </div>
          <div>
            <span className="text-muted-foreground">Vehicles:</span>{' '}
            {report.vehicle_registrations || 'N/A'}
          </div>
        </CardContent>
      </Card>

      {/* Section B */}
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm">B. Dispatch Summary (Per Truck)</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Truck</TableHead>
                <TableHead>Plate Number</TableHead>
                <TableHead>Bags</TableHead>
                <TableHead>Weight (kg)</TableHead>
                <TableHead>Traceability</TableHead>
                <TableHead>Batch Refs</TableHead>
                <TableHead>Quality Report</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {trucks.map((truck, index) => (
                <TableRow key={index}>
                  <TableCell>{index + 1}</TableCell>
                  <TableCell>{truck.truck_number}</TableCell>
                  <TableCell>{truck.total_bags_loaded}</TableCell>
                  <TableCell>{truck.total_weight_store?.toLocaleString()}</TableCell>
                  <TableCell>
                    <Badge variant={truck.traceability_confirmed ? 'default' : 'secondary'}>
                      {truck.traceability_confirmed ? 'Yes' : 'No'}
                    </Badge>
                  </TableCell>
                  <TableCell>{truck.lot_batch_references || 'N/A'}</TableCell>
                  <TableCell>
                    <Badge variant={truck.quality_report_attached ? 'default' : 'secondary'}>
                      {truck.quality_report_attached ? 'Yes' : 'No'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Section C */}
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm">C. Buyer Weighing & Verification</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Truck</TableHead>
                <TableHead>Buyer Bags</TableHead>
                <TableHead>Buyer Weight (kg)</TableHead>
                <TableHead>Store Weight (kg)</TableHead>
                <TableHead>Difference (kg)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {verification.map((v, index) => (
                <TableRow key={index}>
                  <TableCell>{v.truck_number}</TableCell>
                  <TableCell>{v.buyer_bags_count}</TableCell>
                  <TableCell>{v.buyer_weight?.toLocaleString()}</TableCell>
                  <TableCell>{v.store_weight?.toLocaleString()}</TableCell>
                  <TableCell className={v.difference !== 0 ? (v.difference > 0 ? 'text-green-600' : 'text-destructive') : ''}>
                    {v.difference > 0 ? '+' : ''}{v.difference?.toFixed(1)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Section D */}
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm">D. Buyer Quality Checks</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div>
            <span className="text-muted-foreground">Quality Checked by Buyer:</span>{' '}
            <Badge variant={report.quality_checked_by_buyer ? 'default' : 'secondary'}>
              {report.quality_checked_by_buyer ? 'Yes' : 'No'}
            </Badge>
          </div>
          {report.buyer_quality_remarks && (
            <div>
              <span className="text-muted-foreground">Remarks:</span>{' '}
              {report.buyer_quality_remarks}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section E */}
      {(report.bags_deducted > 0 || deductionReasons.length > 0) && (
        <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-sm">E. Bag & Weight Deductions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div>
              <span className="text-muted-foreground">Bags Deducted:</span>{' '}
              {report.bags_deducted}
            </div>
            <div>
              <span className="text-muted-foreground">Total Deducted Weight:</span>{' '}
              {report.total_deducted_weight} kg
            </div>
            <div>
              <span className="text-muted-foreground">Reasons:</span>{' '}
              {deductionReasons.join(', ') || 'N/A'}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Section F */}
      {report.remarks && (
        <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-sm">F. Remarks & Observations</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {report.remarks}
          </CardContent>
        </Card>
      )}

      {/* Attachment */}
      {report.attachment_url && (
        <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-sm">Attachment</CardTitle>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={() => void openAttachmentWithFeedback(report.attachment_url)}>
              <Download className="h-4 w-4 mr-2" />
              {report.attachment_name || 'Download Attachment'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Weigh Bridge Tickets */}
      {report.weighbridge_tickets && (report.weighbridge_tickets as any[]).length > 0 && (
        <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <QrCode className="h-4 w-4" />
              Weigh Bridge Tickets ({(report.weighbridge_tickets as any[]).length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(report.weighbridge_tickets as any[]).map((ticket: any, index: number) => (
                <div key={ticket.id || index} className="border rounded-lg p-3 flex gap-3">
                  {ticket.photo_url && (
                    <a href={ticket.photo_url} target="_blank" rel="noopener noreferrer">
                      <img
                        src={ticket.photo_url}
                        alt={`Ticket ${index + 1}`}
                        className="w-20 h-20 rounded object-cover border hover:opacity-80 transition-opacity"
                      />
                    </a>
                  )}
                  <div className="flex-1 min-w-0">
                    <Badge variant="secondary" className="text-xs mb-1">Ticket #{index + 1}</Badge>
                    <p className="text-xs font-mono truncate">{ticket.qr_data}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Scanned: {new Date(ticket.scanned_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Metadata */}
      <div className="text-xs text-muted-foreground">
        Submitted by {report.created_by_name} on {format(new Date(report.created_at), 'dd MMM yyyy HH:mm')}
      </div>
    </div>
  );
};

export default EUDRDispatchReportsList;
