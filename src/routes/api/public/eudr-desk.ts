import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { EudrDeskInput, EudrDeskOutput } from "@/lib/api-schemas/eudr";
import { eudrDesk, requireEudrStaff } from "@/lib/eudr-desk.server";

// The phone EUDR screen: the documented, available and sold figures with the newest documents and sales.
// Reads run as the caller, and staff the website would turn away are refused rather than shown an empty list.
export const Route = createFileRoute("/api/public/eudr-desk")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getEudrDesk",
        input: EudrDeskInput,
        output: EudrDeskOutput,
        handler: async ({ supabase, userId, input }) => {
          const access = await requireEudrStaff(supabase, userId);
          return eudrDesk(supabase, input.search, access);
        },
      }),
    ),
  },
});
