import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { DepositCheckInput, DepositCheckOutput, DepositInput, DepositOutput } from "@/lib/api-schemas/vault-money";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { checkDeposit, requireOpenVault, startDeposit } from "@/lib/vault-money.server";

// Putting money into the caller's own wallet by mobile money, inside the open vault: the payment prompt and
// its progress, through the website's own deposit services.
export const Route = createFileRoute("/api/public/vault-deposit")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "checkMyDeposit",
        input: DepositCheckInput,
        output: DepositCheckOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          return checkDeposit(supabase, input.reference);
        },
      }),
      apiPost({
        name: "startMyDeposit",
        input: DepositInput,
        output: DepositOutput,
        handler: async ({ supabase, userId, input }) => {
          const employee = await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return startDeposit(supabase, userId, employee.email, input);
        },
      }),
    ),
  },
});
