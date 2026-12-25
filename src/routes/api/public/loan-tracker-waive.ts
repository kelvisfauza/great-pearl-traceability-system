import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { LoanActionOutput, WaivePenaltyInput } from "@/lib/api-schemas/loan-tracker";
import { waivePenalty } from "@/lib/loan-tracker.server";

// The Super Admin waives a penalty still owed on a loan, with a reason.
export const Route = createFileRoute("/api/public/loan-tracker-waive")({
  server: {
    handlers: apiHandlers(apiPost({ name: "waiveLoanPenalty", input: WaivePenaltyInput, output: LoanActionOutput, handler: async ({ supabase, userId, input }) => waivePenalty(supabase, userId, input) })),
  },
});
