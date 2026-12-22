import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { InvestDeskOutput, InvestInput, InvestSavedOutput } from "@/lib/api-schemas/invest";
import { invest, investDesk } from "@/lib/invest.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// The caller's own Invest & Earn: what is growing, what was paid, and a new investment made through the
// website's investment service.
export const Route = createFileRoute("/api/public/investments")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMyInvestments",
        output: InvestDeskOutput,
        handler: async ({ supabase, userId }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return investDesk(supabase, userId);
        },
      }),
      apiPost({
        name: "createMyInvestment",
        input: InvestInput,
        output: InvestSavedOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return invest(supabase, userId, input.amount);
        },
      }),
    ),
  },
});
