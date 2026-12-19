import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { TreasuryActionOutput, TreasuryFundInput } from "@/lib/api-schemas/treasury";
import { fundAccount } from "@/lib/treasury.server";

// Funding a treasury account from the phone, through the website's own routine. Super Admin only.
export const Route = createFileRoute("/api/public/treasury-fund")({
  server: { handlers: apiHandlers(apiPost({ name: "fundTreasuryAccount", input: TreasuryFundInput, output: TreasuryActionOutput, handler: async ({ supabase, userId, input }) => fundAccount(supabase, userId, input) })) },
});
