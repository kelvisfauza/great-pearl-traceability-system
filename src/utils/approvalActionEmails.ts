import { supabase } from '@/integrations/supabase/client';
import { sendApprovalActionEmailsWith, type ApprovalEmailParams } from '@/lib/approvalActionEmails.core';

/**
 * Generate approval tokens and send emails with approve/reject buttons
 * to the appropriate approvers based on the current approval stage.
 */
export const sendApprovalActionEmails = (params: ApprovalEmailParams, stage: 'finance' | 'admin') =>
  sendApprovalActionEmailsWith(supabase, params, stage);
