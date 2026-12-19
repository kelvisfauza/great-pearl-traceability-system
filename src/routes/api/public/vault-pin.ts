import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { SetVaultPinInput, VaultStepOutput } from "@/lib/api-schemas/vault";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { setVaultPin } from "@/lib/vault.server";

// Creates the caller's first vault PIN, or replaces it with the current PIN or a reset code as proof.
export const Route = createFileRoute("/api/public/vault-pin")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setMyVaultPin",
        input: SetVaultPinInput,
        output: VaultStepOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          return setVaultPin(supabase, input);
        },
      }),
    ),
  },
});
