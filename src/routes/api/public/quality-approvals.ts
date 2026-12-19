import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ApprovalDecisionInput, ApprovalDecisionOutput, AssessmentApprovalsOutput } from "@/lib/api-schemas/quality";
import { assessmentApprovals, decideApproval } from "@/lib/quality-approval.server";

// The Head of Quality's approvals on the phone: the assessments waiting, the newest reviews, and the decision.
// Who may decide is checked here on every call, never taken from the phone.
export const Route = createFileRoute("/api/public/quality-approvals")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listAssessmentApprovals",
        output: AssessmentApprovalsOutput,
        handler: ({ supabase, userId }) => assessmentApprovals(supabase, userId),
      }),
      apiPost({
        name: "decideAssessmentApproval",
        input: ApprovalDecisionInput,
        output: ApprovalDecisionOutput,
        handler: ({ supabase, userId, input }) => decideApproval(supabase, userId, input),
      }),
    ),
  },
});
