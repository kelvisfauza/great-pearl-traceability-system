import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { AdvanceRepayInput, ServiceSavedOutput } from "@/lib/api-schemas/vault-services";
import { repayAdvance } from "@/lib/vault-services.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// Repaying the caller's own salary advance from the wallet's own money, through the website's repayment routine.
export const Route = createFileRoute("/api/public/salary-advance-repayment")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "repayMySalaryAdvance",
        input: AdvanceRepayInput,
        output: ServiceSavedOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return repayAdvance(supabase, userId, input);
        },
      }),
    ),
  },
});
