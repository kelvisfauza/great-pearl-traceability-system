import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { SettingsRecordsInput, SettingsRecordsOutput } from "@/lib/api-schemas/settings-controls";
import { getSettingsRecords } from "@/lib/settings-controls.server";

// The view-only lists of System Settings on the phone: message checks, audit history and payout status. Administrators only.
export const Route = createFileRoute("/api/public/settings-records")({
  server: { handlers: apiHandlers(apiGet({ name: "getSettingsRecords", input: SettingsRecordsInput, output: SettingsRecordsOutput, handler: async ({ supabase, userId, input }) => getSettingsRecords(supabase, userId, input.id) })) },
});
