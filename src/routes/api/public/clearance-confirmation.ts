import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ClearanceContractsInput, ClearanceContractsOutput, ConfirmClearanceInput, ConfirmClearanceOutput } from "@/lib/api-schemas/dispatch";
import { clearanceContracts, confirmClearance, requireDispatchStaff } from "@/lib/dispatch.server";

// Procurement's confirmation of a Store clearance from the phone: the contracts it can go against, and the
// confirmation itself through the website's own routine, which decides who may confirm.
export const Route = createFileRoute("/api/public/clearance-confirmation")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getClearanceContracts",
        input: ClearanceContractsInput,
        output: ClearanceContractsOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireDispatchStaff(supabase, userId);
          return clearanceContracts(supabase, input.id);
        },
      }),
      apiPost({
        name: "confirmClearance",
        input: ConfirmClearanceInput,
        output: ConfirmClearanceOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireDispatchStaff(supabase, userId);
          return confirmClearance(supabase, input);
        },
      }),
    ),
  },
});
