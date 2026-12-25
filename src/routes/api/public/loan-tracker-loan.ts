import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { LoanIdInput, LoanTrackerLoanOutput } from "@/lib/api-schemas/loan-tracker";
import { loanTrackerLoan } from "@/lib/loan-tracker.server";

// One loan in the administrators' tracker: its figures, installments, any request waiting and past waivers.
export const Route = createFileRoute("/api/public/loan-tracker-loan")({
  server: {
    handlers: apiHandlers(apiGet({ name: "getLoanTrackerLoan", input: LoanIdInput, output: LoanTrackerLoanOutput, handler: async ({ supabase, userId, input }) => loanTrackerLoan(supabase, userId, input.id) })),
  },
});
