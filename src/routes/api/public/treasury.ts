import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { TreasuryDeskOutput } from "@/lib/api-schemas/treasury";
import { treasuryDesk } from "@/lib/treasury.server";

// The phone's Treasury: account balances, provider figures and open alerts. Administrators and Finance only.
export const Route = createFileRoute("/api/public/treasury")({
  server: { handlers: apiHandlers(apiGet({ name: "getTreasury", output: TreasuryDeskOutput, handler: async ({ supabase, userId }) => treasuryDesk(supabase, userId) })) },
});
