import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { OverdraftChangeInput, OverdraftDeskOutput, ServiceSavedOutput } from "@/lib/api-schemas/vault-services";
import { changeOverdraft, overdraftDesk } from "@/lib/vault-services.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// The caller's own overdraft: limit, what is owed, activity, and turning it on or closing it through the
// website's overdraft service.
export const Route = createFileRoute("/api/public/overdraft")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMyOverdraft",
        output: OverdraftDeskOutput,
        handler: async ({ supabase, userId }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return overdraftDesk(supabase, userId);
        },
      }),
      apiPost({
        name: "changeMyOverdraft",
        input: OverdraftChangeInput,
        output: ServiceSavedOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return changeOverdraft(supabase, userId, input.action);
        },
      }),
    ),
  },
});
