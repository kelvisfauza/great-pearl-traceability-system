import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { TreasuryActionOutput, TreasuryMoveInput } from "@/lib/api-schemas/treasury";
import { moveFunds } from "@/lib/treasury.server";

// Moving money between treasury accounts from the phone, through the website's own routine. Super Admin only.
export const Route = createFileRoute("/api/public/treasury-move")({
  server: { handlers: apiHandlers(apiPost({ name: "moveTreasuryFunds", input: TreasuryMoveInput, output: TreasuryActionOutput, handler: async ({ supabase, userId, input }) => moveFunds(supabase, userId, input) })) },
});
