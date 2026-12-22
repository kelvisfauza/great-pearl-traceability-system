import { finishOnPhone, phoneRefs } from '@/lib/phoneHandoff';
import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useSMSNotifications } from '@/hooks/useSMSNotifications';
import { useSeparationOfDuties } from '@/hooks/useSeparationOfDuties';

interface FinanceApprovalRequest {
  id: string;
  type: string;
  title: string;
  description: string;
  amount: number;
  department: string;
  requestedby: string;
  requestedby_name: string | null;
  daterequested: string;
  priority: string;
  status: string;
  admin_approved_by: string | null;
  admin_approved_at: string | null;
  finance_approved: boolean | null;
  finance_approved_by: string | null;
  finance_approved_at: string | null;
  details: any;
  created_at: string;
}

export const useFinanceApprovals = () => {
  const [requests, setRequests] = useState<FinanceApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const { employee } = useAuth();
  const { sendApprovalRequestSMS } = useSMSNotifications();
  const { checkExpenseRequestEligibility, showSoDViolationWarning } = useSeparationOfDuties();

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('approval_requests')
        .select('*')
        // Finance is the FINAL step - fetch requests that Admin has approved
        .in('status', ['Pending Finance', 'Admin Approved'])
        .order('created_at', { ascending: false });

      if (error) throw error;

      setRequests(data || []);
    } catch (error: any) {
      console.error('Error fetching finance approval requests:', error);
      toast({
        title: "Error",
        description: "Failed to fetch approval requests",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();

    // Subscribe to changes
    const channel = supabase
      .channel('finance-approvals-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'approval_requests'
        },
        () => {
          fetchRequests();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  /**
   * Activates a salary advance after Finance approval
   */
  const activateSalaryAdvance = async (request: FinanceApprovalRequest) => {
    try {
      // Parse the details
      const details = typeof request.details === 'string' 
        ? JSON.parse(request.details) 
        : request.details;

      if (details?.advance_type !== 'salary_advance') {
        console.log('Not a salary advance request, skipping activation');
        return false;
      }

      // Create the actual salary advance record
      const { data: advance, error: advanceError } = await supabase
        .from('employee_salary_advances')
        .insert({
          employee_email: details.employee_email,
          employee_name: details.employee_name,
          original_amount: details.advance_amount,
          remaining_balance: details.advance_amount,
          minimum_payment: details.minimum_payment,
          reason: details.reason,
          created_by: request.requestedby,
          status: 'active'
        })
        .select()
        .single();

      if (advanceError) {
        console.error('Failed to create salary advance:', advanceError);
        return false;
      }

      console.log('✅ Salary advance activated:', advance.id);

      // Send SMS notification to the employee who receives the advance
      try {
        const { data: advanceEmployee } = await supabase
          .from('employees')
          .select('phone, name')
          .eq('email', details.employee_email)
          .single();

        if (advanceEmployee?.phone) {
          const message = `Dear ${advanceEmployee.name}, your salary advance of UGX ${details.advance_amount.toLocaleString()} has been APPROVED and DISBURSED. Minimum monthly payment: UGX ${details.minimum_payment.toLocaleString()}. This will be deducted from your future salary requests. Great Agro Coffee.`;

          await supabase.functions.invoke('send-sms', {
            body: {
              phone: advanceEmployee.phone,
              message: message,
              userName: advanceEmployee.name,
              messageType: 'approval',
              triggeredBy: 'Salary Advance System',
              department: 'HR',
              recipientEmail: details.employee_email
            }
          });

          console.log('✅ SMS notification sent to advance recipient:', advanceEmployee.name);
        }
      } catch (smsError) {
        console.error('SMS notification error for advance recipient (non-blocking):', smsError);
      }

      return true;
    } catch (error) {
      console.error('Error activating salary advance:', error);
      return false;
    }
  };

  const checkEligibility = async (requestId: string) => {
    return await checkExpenseRequestEligibility(requestId);
  };

  const handleFinanceApproval = async (
    requestId: string,
    approve: boolean,
    rejectionReason?: string,
    rejectionComments?: string,
    documentRef?: string,
  ) => {
    try {
      // Approvals and releases are finished on the approver's phone: sent there, nothing decided here.
      if (approve && await finishOnPhone(phoneRefs(requestId))) return 'phone' as const;
      // POLICY: Check self-approval and SoD before proceeding
      const sodCheck = await checkExpenseRequestEligibility(requestId);
      if (!sodCheck.canApprove) {
        // Return the check result so the component can show the delegation modal
        return { blocked: true, reason: sodCheck.reason || 'Approval blocked by policy' };
      }

      const request = requests.find(r => r.id === requestId);

      // POLICY: When paying My Expense requests (Personal Expense / Cash Requisition / Salary Request)
      // Finance must enter the reference number printed on the paper requisition,
      // and that reference must exist in expense_template_refs.
      const myExpenseTypes = ['Cash Requisition', 'Personal Expense', 'Salary Request'];
      if (approve && request && myExpenseTypes.includes(request.type)) {
        const refTrim = (documentRef || '').trim();
        if (!refTrim) {
          toast({
            title: 'Document Reference Required',
            description: `Enter the Ref printed on the ${request.type} paper before paying.`,
            variant: 'destructive',
          });
          return { needsRef: true } as any;
        }
        const { data: refRow } = await supabase
          .from('expense_template_refs' as any)
          .select('ref, used, employee_email, approval_type')
          .eq('ref', refTrim)
          .maybeSingle();
        if (!refRow) {
          toast({
            title: 'Reference Not Found',
            description: `Ref "${refTrim}" was never generated by the system. Cannot pay.`,
            variant: 'destructive',
          });
          return { invalidRef: true } as any;
        }
        // Mark ref as used and link to the request
        try {
          await supabase
            .from('expense_template_refs' as any)
            .update({
              used: true,
              used_at: new Date().toISOString(),
              used_by: employee?.name || employee?.email || 'Finance',
              request_id: requestId,
            })
            .eq('ref', refTrim);
        } catch (e) {
          console.warn('Could not mark ref used:', e);
        }
      }
      
      // Shared server check (decide_finance_approval): Finance permission, all Admin approvals present,
      // no self-approval or repeat approver, row lock, stale-version and audit.
      const { data: decision, error: decisionError } = await supabase.rpc('decide_finance_approval' as any, {
        p_request_id: requestId,
        p_decision: approve ? 'approve' : 'reject',
        p_reason: approve ? null : (rejectionReason || 'Rejected by Finance'),
        p_comments: rejectionComments || null,
        p_expected_updated_at: (request as any)?.updated_at ?? null,
      } as any);
      if (decisionError) throw decisionError;
      const decided = decision as { ok: boolean; error?: string } | null;
      if (!decided?.ok) return { blocked: true, reason: decided?.error || 'This request could not be decided. Refresh and try again.' };
      const { data, error } = await supabase.from('approval_requests').select('*').eq('id', requestId).single();
      if (error) throw error;

      // Salary advance activation now happens after Admin approval (final step)
      // No longer activate on finance approval

      // 🎁 Loyalty reward for the Finance approver (UGX 200, capped 10/day)
      if (approve && employee?.id) {
        try {
          await supabase.rpc('award_approval_reward' as any, {
            user_uuid: employee.id,
            request_id: requestId,
            approval_role: 'finance',
          });
        } catch (e) {
          console.warn('Loyalty reward (finance approval) skipped:', e);
        }
      }

      // Send SMS notification to requester (the HR who submitted the advance request)
      try {
        const { data: requesterEmployee } = await supabase
          .from('employees')
          .select('phone, name')
          .eq('email', data.requestedby)
          .single();

        if (requesterEmployee?.phone) {
          const message = approve
            ? `Your ${data.type} request for UGX ${data.amount.toLocaleString()} has been FULLY APPROVED by Finance. Payment will be processed shortly.`
            : `Your ${data.type} request for UGX ${data.amount.toLocaleString()} has been REJECTED by Finance. Reason: ${rejectionReason}`;

          // Send the requester an outcome message, not an "approve this" prompt.
          await supabase.functions.invoke('send-sms', {
            body: {
              phone: requesterEmployee.phone,
              message: `Dear ${requesterEmployee.name}, ${message}`,
              userName: requesterEmployee.name,
              messageType: approve ? 'request_approved' : 'request_rejected',
            },
          });
        }
      } catch (smsError) {
        console.error('SMS notification error (non-blocking):', smsError);
      }

      toast({
        title: approve ? "Request Fully Approved" : "Request Rejected",
        description: `Request has been ${approve ? 'fully approved. Payment will be processed.' : 'rejected'} successfully`
      });

      await fetchRequests();
      return true;
    } catch (error: any) {
      console.error('Error processing finance approval:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to process request",
        variant: "destructive"
      });
      return false;
    }
  };

  return {
    requests,
    loading,
    handleFinanceApproval,
    checkEligibility,
    refetch: fetchRequests
  };
};
