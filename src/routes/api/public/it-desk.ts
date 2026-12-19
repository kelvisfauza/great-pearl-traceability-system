import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ItDeskOutput } from "@/lib/api-schemas/it";
import { itDesk } from "@/lib/it-desk.server";

// The phone's IT Department summary. IT Management staff and administrators only.
export const Route = createFileRoute("/api/public/it-desk")({
  server: { handlers: apiHandlers(apiGet({ name: "getItDesk", output: ItDeskOutput, handler: async ({ supabase, userId }) => itDesk(supabase, userId) })) },
});
