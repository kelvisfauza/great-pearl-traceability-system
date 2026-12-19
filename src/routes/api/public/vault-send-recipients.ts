import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { SendRecipientsOutput } from "@/lib/api-schemas/vault-services";
import { sendRecipients } from "@/lib/vault-services.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// Fellow employees who can receive wallet money: names and wallet account numbers only.
export const Route = createFileRoute("/api/public/vault-send-recipients")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listSendRecipients",
        output: SendRecipientsOutput,
        handler: async ({ supabase, userId }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return sendRecipients(supabase, userId);
        },
      }),
    ),
  },
});
