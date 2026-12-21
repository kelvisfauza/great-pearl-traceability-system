import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import {
  TreasuryStatementInput,
  TreasuryStatementOutput,
} from "@/lib/api-schemas/treasury";
import { staffStatement } from "@/lib/treasury.server";

// One staff member's wallet statement with the saved details of each transaction. Administrators only.
export const Route = createFileRoute("/api/public/treasury-statement")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getTreasuryStatement",
        input: TreasuryStatementInput,
        output: TreasuryStatementOutput,
        handler: async ({ supabase, userId, input }) =>
          staffStatement(supabase, userId, input.staff, input.skip ?? 0),
      }),
    ),
  },
});
