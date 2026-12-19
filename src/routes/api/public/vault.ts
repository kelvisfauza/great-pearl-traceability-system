import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { OpenVaultInput, VaultOutput, VaultStepOutput } from "@/lib/api-schemas/vault";
import { balanceCheckStatus, requireActiveStaff } from "@/lib/staff-home.server";
import { openVault, vaultStatus } from "@/lib/vault.server";

// The caller's own money vault on the phone: whether a PIN exists, whether it is locked after wrong tries,
// and the PIN check itself. The checks are the website's own routines, run as the caller.
export const Route = createFileRoute("/api/public/vault")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMyVault",
        output: VaultOutput,
        handler: async ({ supabase, userId, request }) => {
          await requireActiveStaff(supabase, userId);
          const [state, balanceCheck] = await Promise.all([vaultStatus(supabase), balanceCheckStatus(supabase)]);
          const site = (process.env["LOVABLE_SITE_URL"] || new URL(request.url).origin).replace(/\/+$/, "");
          return { ...state, balanceCheck, links: { loans: `${site}/quick-loans`, overdraft: `${site}/overdraft` } };
        },
      }),
      apiPost({
        name: "openMyVault",
        input: OpenVaultInput,
        output: VaultStepOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          return openVault(supabase, input.pin);
        },
      }),
    ),
  },
});
