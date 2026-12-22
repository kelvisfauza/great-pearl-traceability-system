import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { InvestEarlyInput, InvestSavedOutput } from "@/lib/api-schemas/invest";
import { withdrawEarly } from "@/lib/invest.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// Takes one of the caller's own growing investments out early, through the website's early-withdrawal service.
export const Route = createFileRoute("/api/public/investment-early-exit")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "withdrawMyInvestmentEarly",
        input: InvestEarlyInput,
        output: InvestSavedOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return withdrawEarly(supabase, userId, input.investmentId);
        },
      }),
    ),
  },
});
