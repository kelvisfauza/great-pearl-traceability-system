import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { TreasuryStaffOutput } from "@/lib/api-schemas/treasury";
import { treasuryStaff } from "@/lib/treasury.server";

// The staff whose wallet statements Treasury can open. Administrators only, as on the website.
export const Route = createFileRoute("/api/public/treasury-staff")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listTreasuryStaff",
        output: TreasuryStaffOutput,
        handler: async ({ supabase, userId }) =>
          treasuryStaff(supabase, userId),
      }),
    ),
  },
});
