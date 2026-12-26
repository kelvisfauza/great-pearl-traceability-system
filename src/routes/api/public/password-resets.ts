import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { DecideResetInput, PasswordResetsOutput, ResetStepOutput } from "@/lib/api-schemas/password-reset";
import { decidePasswordReset, listPasswordResets } from "@/lib/password-reset.server";

// Administrators see the password resets waiting for approval and decide them. Administrators only.
export const Route = createFileRoute("/api/public/password-resets")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listPasswordResets",
        output: PasswordResetsOutput,
        handler: ({ supabase, userId }) => listPasswordResets(supabase, userId),
      }),
      apiPost({
        name: "decidePasswordReset",
        input: DecideResetInput,
        output: ResetStepOutput,
        handler: ({ supabase, userId, input }) => decidePasswordReset(supabase, userId, input),
      }),
    ),
  },
});
