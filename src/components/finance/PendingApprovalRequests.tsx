import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { 
  CheckCircle, 
  XCircle, 
  DollarSign, 
  Calendar, 
  User, 
  Eye,
  Clock,
  FileText
} from 'lucide-react';
import { useFinanceApprovals } from '@/hooks/useFinanceApprovals';
import PartPayControl from '@/components/finance/PartPayControl';
import { RejectionModal } from '@/components/workflow/RejectionModal';
import { DelegateApprovalModal } from '@/components/approval/DelegateApprovalModal';
import { useAuth } from '@/contexts/AuthContext';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DisbursePaymentModal, DisburseTarget } from '@/components/approval/DisbursePaymentModal';

const PendingApprovalRequests = () => {
  const { requests, loading, handleFinanceApproval } = useFinanceApprovals();
  const { employee } = useAuth();
  const [selectedRequest, setSelectedRequest] = useState<any>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [rejectionModalOpen, setRejectionModalOpen] = useState(false);
  const [requestToReject, setRequestToReject] = useState<string | null>(null);
  const [processing, setProcessing] = useState<string | null>(null);
  const [delegateModal, setDelegateModal] = useState<{ open: boolean; reason: string; requestId: string; amount: number; title?: string }>({ open: false, reason: '', requestId: '', amount: 0 });
  const [refModal, setRefModal] = useState<{ open: boolean; requestId: string; type: string; title: string; ref: string }>({ open: false, requestId: '', type: '', title: '', ref: '' });
  const [disburseTarget, setDisburseTarget] = useState<DisburseTarget | null>(null);
  const [pendingRef, setPendingRef] = useState<string | undefined>(undefined);
  const [approvedIds, setApprovedIds] = useState<Set<string>>(new Set());

  const MY_EXPENSE_TYPES = ['Cash Requisition', 'Personal Expense', 'Salary Request'];

  const handleApprove = async (requestId: string, providedRef?: string) => {
    const req = requests.find(r => r.id === requestId);
    // For My Expense types, force ref entry first
    if (req && MY_EXPENSE_TYPES.includes(req.type) && !providedRef) {
      setRefModal({ open: true, requestId, type: req.type, title: req.title, ref: '' });
      return;
    }
    if (!req) return;
    setRefModal({ open: false, requestId: '', type: '', title: '', ref: '' });
    // One step: choose payment method, then approve + disburse together.
    const details = typeof req.details === 'string' ? (() => { try { return JSON.parse(req.details); } catch { return {}; } })() : (req.details || {});
    setPendingRef(providedRef);
    setDisburseTarget({
      requestId: req.id,
      title: req.title,
      amount: Number(req.amount) || 0,
      phone: (req as any).disbursement_phone || details?.recipient_phone || details?.phone || '',
      recipientName: details?.recipient_name || details?.employee_name || req.requestedby_name || req.requestedby,
    });
  };

  const approveBeforePayout = async (): Promise<boolean> => {
    if (!disburseTarget) return false;
    const requestId = disburseTarget.requestId;
    if (approvedIds.has(requestId)) return true; // approved earlier, payout retry
    const req = requests.find(r => r.id === requestId);
    setProcessing(requestId);
    const result = await handleFinanceApproval(requestId, true, undefined, undefined, pendingRef);
    setProcessing(null);
    if (result && typeof result === 'object' && 'blocked' in result) {
      setDisburseTarget(null);
      setDelegateModal(({ open: true, reason: (result as any).reason, requestId, amount: req?.amount || 0, title: req?.title } as any));
      return false;
    }
    if (result && typeof result === 'object' && ('needsRef' in result || 'invalidRef' in result)) {
      setDisburseTarget(null);
      if (req) setRefModal({ open: true, requestId, type: req.type, title: req.title, ref: pendingRef || '' });
      return false;
    }
    if (result !== true) return false;
    setApprovedIds(prev => new Set(prev).add(requestId));
    return true;
  };

  const handleRejectClick = (requestId: string) => {
    setRequestToReject(requestId);
    setRejectionModalOpen(true);
  };

  const handleConfirmRejection = async (reason: string, comments?: string) => {
    if (!requestToReject) return;
    
    setProcessing(requestToReject);
    await handleFinanceApproval(requestToReject, false, reason, comments);
    setProcessing(null);
    setRequestToReject(null);
  };

  const handleViewDetails = (request: any) => {
    setSelectedRequest(request);
    setShowDetails(true);
  };

  const getPriorityColor = (priority: string) => {
    switch (priority?.toLowerCase()) {
      case 'high':
        return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300';
      case 'medium':
        return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300';
      case 'low':
        return 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300';
      default:
        return 'bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-300';
    }
  };

  const getTypeColor = (type: string) => {
    const typeColors: Record<string, string> = {
      'Expense': 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
      'Salary Payment': 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300',
      'Money Request': 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
      'Requisition': 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    };
    return typeColors[type] || 'bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-300';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <Clock className="h-8 w-8 animate-spin mx-auto mb-2 text-primary" />
          <p className="text-sm text-muted-foreground">Loading approval requests...</p>
        </div>
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Pending Finance Final Approval</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <FileText className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">No requests pending finance final approval</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Pending Finance Final Approval</span>
            <Badge variant="outline" className="ml-2">
              {requests.length} {requests.length === 1 ? 'request' : 'requests'}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {requests.map((request) => (
              <Card key={request.id} className="border-l-4 border-l-orange-500">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <h3 className="font-semibold text-lg">{request.title}</h3>
                        <Badge className={getTypeColor(request.type)}>
                          {request.type}
                        </Badge>
                        <Badge className={getPriorityColor(request.priority)}>
                          {request.priority}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground mb-3">
                        {request.description}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4 text-sm">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-xs text-muted-foreground">Requested By</p>
                        <p className="font-medium">
                          {request.requestedby_name || request.requestedby}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-xs text-muted-foreground">Date</p>
                        <p className="font-medium">{request.daterequested}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <DollarSign className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-xs text-muted-foreground">Amount</p>
                        <p className="font-medium">
                          UGX {request.amount.toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-xs text-muted-foreground">Admin Approved By</p>
                        <p className="font-medium text-xs">
                          {request.admin_approved_by || 'Admin'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleViewDetails(request)}
                    >
                      <Eye className="h-4 w-4 mr-1" />
                      Details
                    </Button>
                    <PartPayControl sourceType="expense" sourceId={request.id} totalAmount={Number((request as any).amount) || 0} payeeName={(request as any).requestedby_name || (request as any).requestedBy} />
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleRejectClick(request.id)}
                      disabled={processing === request.id}
                    >
                      <XCircle className="h-4 w-4 mr-1" />
                      Reject
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleApprove(request.id)}
                      disabled={processing === request.id}
                      className="bg-emerald-600 hover:bg-emerald-700"
                    >
                      <CheckCircle className="h-4 w-4 mr-1" />
                      {processing === request.id ? 'Processing...' : 'Approve & Pay'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Details Modal */}
      <Dialog open={showDetails} onOpenChange={setShowDetails}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Request Details</DialogTitle>
          </DialogHeader>
          {selectedRequest && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Type</p>
                  <p className="text-sm">{selectedRequest.type}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Priority</p>
                  <p className="text-sm">{selectedRequest.priority}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Amount</p>
                  <p className="text-sm">UGX {selectedRequest.amount.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Department</p>
                  <p className="text-sm">{selectedRequest.department}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Requested By</p>
                  <p className="text-sm">
                    {selectedRequest.requestedby_name || selectedRequest.requestedby}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Date Requested</p>
                  <p className="text-sm">{selectedRequest.daterequested}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Admin Approved By</p>
                  <p className="text-sm">{selectedRequest.admin_approved_by}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Admin Approved At</p>
                  <p className="text-sm">
                    {selectedRequest.admin_approved_at
                      ? new Date(selectedRequest.admin_approved_at).toLocaleString()
                      : 'N/A'}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-1">Description</p>
                <p className="text-sm">{selectedRequest.description}</p>
              </div>
              {selectedRequest.details && (
                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Additional Details
                  </p>
                  <pre className="text-xs bg-muted p-2 rounded overflow-auto">
                    {JSON.stringify(
                      typeof selectedRequest.details === 'string'
                        ? JSON.parse(selectedRequest.details)
                        : selectedRequest.details,
                      null,
                      2
                    )}
                  </pre>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Rejection Modal */}
      <RejectionModal
        open={rejectionModalOpen}
        onClose={() => {
          setRejectionModalOpen(false);
          setRequestToReject(null);
        }}
        onConfirm={handleConfirmRejection}
        title="Reject Finance Approval"
        description="Please provide a reason for rejecting this request."
      />
      {/* Disbursement Modal — choose Yo / GosentePay / Cash after final approval */}
      <DisbursePaymentModal
        target={disburseTarget}
        onClose={() => setDisburseTarget(null)}
        onBeforeSend={approveBeforePayout}
        confirmLabel="Approve & Release"
      />

      {/* Delegation Modal */}
      <DelegateApprovalModal
        open={delegateModal.open}
        onClose={() => setDelegateModal({ open: false, reason: '', requestId: '', amount: 0 })}
        violationReason={delegateModal.reason}
        requestId={delegateModal.requestId}
        requestType="expense_request"
        requestAmount={delegateModal.amount}
        requestTitle={delegateModal.title!}
      />

      {/* Document Reference Modal — Finance must enter the ref printed on the paper requisition */}
      <Dialog open={refModal.open} onOpenChange={(o) => !o && setRefModal({ open: false, requestId: '', type: '', title: '', ref: '' })}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Enter Document Reference</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              You're paying a <strong>{refModal.type}</strong> request: <em>{refModal.title}</em>.
              Enter the <strong>Ref</strong> number printed on the paper form. The system will verify it exists before paying.
            </p>
            <div>
              <Label htmlFor="doc-ref">Document Reference</Label>
              <Input
                id="doc-ref"
                autoFocus
                placeholder="e.g. CR-260512-ABC12"
                value={refModal.ref}
                onChange={(e) => setRefModal((s) => ({ ...s, ref: e.target.value }))}
                className="font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setRefModal({ open: false, requestId: '', type: '', title: '', ref: '' })}>Cancel</Button>
              <Button
                disabled={!refModal.ref.trim() || processing === refModal.requestId}
                onClick={() => handleApprove(refModal.requestId, refModal.ref.trim())}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                {processing === refModal.requestId ? 'Verifying…' : 'Continue to payment'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PendingApprovalRequests;
