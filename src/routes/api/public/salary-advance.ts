import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { AdvanceDeskOutput, AdvanceRequestInput, ServiceSavedOutput } from "@/lib/api-schemas/vault-services";
import { advanceDesk, requestAdvance } from "@/lib/vault-services.server";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { requireOpenVault } from "@/lib/vault-money.server";

// The caller's own salary advance: where it stands, and a new request saved as the website's form saves it.
export const Route = createFileRoute("/api/public/salary-advance")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMySalaryAdvance",
        output: AdvanceDeskOutput,
        handler: async ({ supabase, userId }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return advanceDesk(supabase, userId);
        },
      }),
      apiPost({
        name: "requestMySalaryAdvance",
        input: AdvanceRequestInput,
        output: ServiceSavedOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          await requireOpenVault(supabase);
          return requestAdvance(supabase, userId, input);
        },
      }),
    ),
  },
});
