import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { VaultResetCodeOutput } from "@/lib/api-schemas/vault";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { sendVaultResetCode } from "@/lib/vault.server";

// The free way back into a forgotten vault: the existing reset service sends a code to the caller's own saved
// phone and email (the request names no recipient) and limits how often it can be asked.
export const Route = createFileRoute("/api/public/vault-reset-code")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sendMyVaultResetCode",
        output: VaultResetCodeOutput,
        handler: async ({ supabase, userId }) => {
          await requireActiveStaff(supabase, userId);
          return sendVaultResetCode(supabase);
        },
      }),
    ),
  },
});
