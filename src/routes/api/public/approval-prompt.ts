import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { SendApprovalToPhoneInput, SendApprovalToPhoneOutput } from "@/lib/api-schemas/approval-prompt";
import { sendApprovalToPhone } from "@/lib/approval-prompt.server";

// The website sends an approval to the approver's own phone. It decides nothing: the phone's approval
// operations, with the shared checks, still make the decision.
export const Route = createFileRoute("/api/public/approval-prompt")({
  server: {
    handlers: apiHandlers(
      apiPost({ name: "sendApprovalToPhone", input: SendApprovalToPhoneInput, output: SendApprovalToPhoneOutput, handler: async ({ supabase, userId, input }) => sendApprovalToPhone(supabase, userId, input) }),
    ),
  },
});
