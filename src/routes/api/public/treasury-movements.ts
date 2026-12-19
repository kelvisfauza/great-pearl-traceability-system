import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { TreasuryMovementsInput, TreasuryMovementsOutput } from "@/lib/api-schemas/treasury";
import { treasuryMovements } from "@/lib/treasury.server";

// The newest movements of one treasury account. Administrators only, as on the website.
export const Route = createFileRoute("/api/public/treasury-movements")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getTreasuryMovements", input: TreasuryMovementsInput, output: TreasuryMovementsOutput, handler: async ({ supabase, userId, input }) => treasuryMovements(supabase, userId, input.account) }),
    ),
  },
});
