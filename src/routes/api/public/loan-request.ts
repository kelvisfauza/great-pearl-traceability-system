import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { LoanRequestDeskOutput, LoanSubmitInput, LoanSubmitOutput } from "@/lib/api-schemas/loan-request";
import { loanRequestDesk, submitLoan } from "@/lib/loan-request.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// Asking for a loan from the phone: what can be asked for, and the signed request saved as the website saves it.
export const Route = createFileRoute("/api/public/loan-request")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getLoanRequestDesk",
        output: LoanRequestDeskOutput,
        handler: async ({ supabase, userId }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return loanRequestDesk(supabase, userId);
        },
      }),
      apiPost({
        name: "submitLoanRequest",
        input: LoanSubmitInput,
        output: LoanSubmitOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return submitLoan(supabase, userId, input);
        },
      }),
    ),
  },
});
