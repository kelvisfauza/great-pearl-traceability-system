import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { WithdrawalCodeInput, WithdrawalCodeOutput } from "@/lib/api-schemas/vault-money";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault, sendWithdrawalCode } from "@/lib/vault-money.server";

// Sends the caller their withdrawal code through the existing code service, which picks the recipient from
// the caller's own saved record and limits how often a code can be asked for.
export const Route = createFileRoute("/api/public/vault-withdrawal-code")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sendMyWithdrawalCode",
        input: WithdrawalCodeInput,
        output: WithdrawalCodeOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return sendWithdrawalCode(supabase, userId, input);
        },
      }),
    ),
  },
});
