import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { LoanActionOutput, RequestWalletRepaymentInput } from "@/lib/api-schemas/loan-tracker";
import { requestWalletRepayment } from "@/lib/loan-tracker.server";

// An administrator asks a borrower to approve a loan repayment from their wallet.
export const Route = createFileRoute("/api/public/loan-tracker-request")({
  server: {
    handlers: apiHandlers(apiPost({ name: "requestLoanWalletRepayment", input: RequestWalletRepaymentInput, output: LoanActionOutput, handler: async ({ supabase, userId, input }) => requestWalletRepayment(supabase, userId, input) })),
  },
});
