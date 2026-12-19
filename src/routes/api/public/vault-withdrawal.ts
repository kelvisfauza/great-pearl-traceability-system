import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  WithdrawalDeskInput,
  WithdrawalDeskOutput,
  WithdrawalRequestInput,
  WithdrawalRequestOutput,
} from "@/lib/api-schemas/vault-money";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requestWithdrawal, requireOpenVault, withdrawalDesk } from "@/lib/vault-money.server";

// Withdrawing from the caller's own wallet on the phone, inside the open vault: what can be taken out, the
// service charge for an amount, and the request itself, saved as the website saves it once the code is right.
export const Route = createFileRoute("/api/public/vault-withdrawal")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMyWithdrawalDesk",
        input: WithdrawalDeskInput,
        output: WithdrawalDeskOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return withdrawalDesk(supabase, userId, input.amount);
        },
      }),
      apiPost({
        name: "requestMyWithdrawal",
        input: WithdrawalRequestInput,
        output: WithdrawalRequestOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return requestWithdrawal(supabase, userId, input);
        },
      }),
    ),
  },
});
