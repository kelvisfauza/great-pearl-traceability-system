import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { MaintenanceInput, MaintenanceOutput } from "@/lib/api-schemas/it";
import { setMaintenance } from "@/lib/it-desk.server";

// The maintenance switch for the published site, through the website's own guarded routine. Administrators only.
export const Route = createFileRoute("/api/public/maintenance")({
  server: { handlers: apiHandlers(apiPost({ name: "setMaintenance", input: MaintenanceInput, output: MaintenanceOutput, handler: async ({ supabase, userId, input }) => setMaintenance(supabase, userId, input) })) },
});
