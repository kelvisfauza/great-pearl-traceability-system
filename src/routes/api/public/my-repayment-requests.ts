import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { DecideRepaymentRequestInput, DecideRepaymentRequestOutput, MyRepaymentRequestsOutput } from "@/lib/api-schemas/loan-tracker";
import { decideRepaymentRequest, myRepaymentRequests } from "@/lib/loan-tracker.server";

// The borrower's side: loan repayments an administrator asked them to approve from their wallet, and their answer.
export const Route = createFileRoute("/api/public/my-repayment-requests")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "listMyRepaymentRequests", output: MyRepaymentRequestsOutput, handler: async ({ supabase, userId }) => myRepaymentRequests(supabase, userId) }),
      apiPost({ name: "decideMyRepaymentRequest", input: DecideRepaymentRequestInput, output: DecideRepaymentRequestOutput, handler: async ({ supabase, userId, input }) => decideRepaymentRequest(supabase, userId, input) }),
    ),
  },
});
