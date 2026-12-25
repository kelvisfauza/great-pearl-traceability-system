import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { CollectByPhoneInput, LoanActionOutput } from "@/lib/api-schemas/loan-tracker";
import { collectByPhone } from "@/lib/loan-tracker.server";

// An administrator sends a mobile-money payment prompt to a borrower's phone for a loan repayment.
export const Route = createFileRoute("/api/public/loan-tracker-collect")({
  server: {
    handlers: apiHandlers(apiPost({ name: "collectLoanByPhone", input: CollectByPhoneInput, output: LoanActionOutput, handler: async ({ supabase, userId, input }) => collectByPhone(supabase, userId, input) })),
  },
});
