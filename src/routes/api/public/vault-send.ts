import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { SendDeskInput, SendDeskOutput, SendMoneyInput, SendMoneyOutput } from "@/lib/api-schemas/vault-services";
import { sendDesk, sendMoney } from "@/lib/vault-services.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// Sending wallet money to a fellow employee from the phone, inside the open vault: what can be sent, how an
// amount would be paid for, and the transfer itself through the website's transfer routine.
export const Route = createFileRoute("/api/public/vault-send")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMySendDesk",
        input: SendDeskInput,
        output: SendDeskOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return sendDesk(supabase, userId, input.amount);
        },
      }),
      apiPost({
        name: "sendMyMoney",
        input: SendMoneyInput,
        output: SendMoneyOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return sendMoney(supabase, userId, input);
        },
      }),
    ),
  },
});
