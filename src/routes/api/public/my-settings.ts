import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPatch } from "@/lib/api-route";
import { ProfileUpdateInput, ProfileUpdateOutput, SettingsDeskOutput } from "@/lib/api-schemas/settings";
import { settingsDesk, updateMyProfile } from "@/lib/settings.server";

// The phone's Settings: the caller's own profile, and the System Settings controls for administrators.
export const Route = createFileRoute("/api/public/my-settings")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMySettings",
        output: SettingsDeskOutput,
        handler: async ({ supabase, userId, request }) => settingsDesk(supabase, userId, (process.env["LOVABLE_SITE_URL"] || new URL(request.url).origin).replace(/\/+$/, "")),
      }),
      apiPatch({ name: "updateMyProfile", input: ProfileUpdateInput, output: ProfileUpdateOutput, handler: async ({ supabase, userId, input }) => updateMyProfile(supabase, userId, input) }),
    ),
  },
});
