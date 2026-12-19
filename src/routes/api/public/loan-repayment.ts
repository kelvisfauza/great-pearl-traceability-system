import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { LoanRepaymentDeskInput, LoanRepaymentDeskOutput, LoanRepaymentInput, LoanRepaymentOutput } from "@/lib/api-schemas/loan-request";
import { loanRepaymentDesk, repayLoan } from "@/lib/loan-repay.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// Repaying the caller's own loan from their own wallet: the payoff and every check are done by the database.
export const Route = createFileRoute("/api/public/loan-repayment")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getLoanRepayment",
        input: LoanRepaymentDeskInput,
        output: LoanRepaymentDeskOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return loanRepaymentDesk(supabase, input.loanId);
        },
      }),
      apiPost({
        name: "repayMyLoan",
        input: LoanRepaymentInput,
        output: LoanRepaymentOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return repayLoan(supabase, userId, input);
        },
      }),
    ),
  },
});
