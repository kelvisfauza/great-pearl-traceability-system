import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { LoanTermsInput, LoanTermsOutput } from "@/lib/api-schemas/loan-request";
import { loanTerms } from "@/lib/loan-request.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// The figures and the full terms of a loan the caller is about to sign. Saves nothing.
export const Route = createFileRoute("/api/public/loan-terms")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "getLoanTerms",
        input: LoanTermsInput,
        output: LoanTermsOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return loanTerms(supabase, userId, input);
        },
      }),
    ),
  },
});
