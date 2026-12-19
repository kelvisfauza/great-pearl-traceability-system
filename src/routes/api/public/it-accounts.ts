import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ItAccountsOutput } from "@/lib/api-schemas/it";
import { itAccounts } from "@/lib/it-desk.server";

// Staff accounts for the phone's IT Department. Administrators only.
export const Route = createFileRoute("/api/public/it-accounts")({
  server: { handlers: apiHandlers(apiGet({ name: "listItAccounts", output: ItAccountsOutput, handler: async ({ supabase, userId }) => itAccounts(supabase, userId) })) },
});
