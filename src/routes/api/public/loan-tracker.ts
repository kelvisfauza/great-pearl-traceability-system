import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { LoanTrackerOutput } from "@/lib/api-schemas/loan-tracker";
import { loanTracker } from "@/lib/loan-tracker.server";

// The administrators' loan tracker on the phone: active loans, what is due next and the newest repayments.
export const Route = createFileRoute("/api/public/loan-tracker")({
  server: {
    handlers: apiHandlers(apiGet({ name: "getLoanTracker", output: LoanTrackerOutput, handler: async ({ supabase, userId }) => loanTracker(supabase, userId) })),
  },
});
