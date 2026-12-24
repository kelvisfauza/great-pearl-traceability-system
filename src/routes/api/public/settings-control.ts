import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { SaveSettingsControlInput, SaveSettingsControlOutput, SettingsControlInput, SettingsControlOutput } from "@/lib/api-schemas/settings-controls";
import { getSettingsControl, saveSettingsControl } from "@/lib/settings-controls.server";

// One System Settings control on the phone: its questions and saved answers, and saving changed answers. Administrators only.
export const Route = createFileRoute("/api/public/settings-control")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getSettingsControl", input: SettingsControlInput, output: SettingsControlOutput, handler: async ({ supabase, userId, input }) => getSettingsControl(supabase, userId, input.id) }),
      apiPost({ name: "saveSettingsControl", input: SaveSettingsControlInput, output: SaveSettingsControlOutput, handler: async ({ supabase, userId, input }) => saveSettingsControl(supabase, userId, input) }),
    ),
  },
});
