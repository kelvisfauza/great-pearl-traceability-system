import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { LoanEvaluationInput, LoanEvaluationOutput } from "@/lib/api-schemas/loan-request";
import { evaluateLoan } from "@/lib/loan-request.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// The website's loan evaluation, run for the caller's own request before it can be sent.
export const Route = createFileRoute("/api/public/loan-evaluation")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "evaluateMyLoan",
        input: LoanEvaluationInput,
        output: LoanEvaluationOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return evaluateLoan(supabase, userId, input);
        },
      }),
    ),
  },
});
