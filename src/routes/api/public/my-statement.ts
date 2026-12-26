import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { BuyStatementInput, BuyStatementOutput, StatementInput, StatementQuoteOutput } from "@/lib/api-schemas/my-statement";
import { buyMyStatement, quoteMyStatement } from "@/lib/my-statement.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// The caller's own wallet statement as a PDF, priced per page. Both steps need the open vault.
export const Route = createFileRoute("/api/public/my-statement")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "quoteMyStatement",
        input: StatementInput,
        output: StatementQuoteOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireOpenVault(supabase);
          return quoteMyStatement(supabase, userId, input.period);
        },
      }),
      apiPost({
        name: "buyMyStatement",
        input: BuyStatementInput,
        output: BuyStatementOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireOpenVault(supabase);
          return buyMyStatement(supabase, userId, input);
        },
      }),
    ),
  },
});
