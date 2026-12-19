import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { VaultRecoveryOutput } from "@/lib/api-schemas/vault";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { recoverVaultPin } from "@/lib/vault.server";

// The paid way back into a forgotten vault: the existing service takes the recovery fee from the caller's own
// wallet (at most three times a day), sets a new PIN and sends it to their saved phone and email.
export const Route = createFileRoute("/api/public/vault-pin-recovery")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "recoverMyVaultPin",
        output: VaultRecoveryOutput,
        handler: async ({ supabase, userId }) => {
          await requireActiveStaff(supabase, userId);
          return recoverVaultPin(supabase);
        },
      }),
    ),
  },
});
