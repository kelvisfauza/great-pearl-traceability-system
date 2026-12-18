import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { SignInEmailInput, SignInEmailOutput } from "@/lib/api-schemas/staff-session";

// Staff may sign in with the alternate email on their staff record; sign-in itself only knows the main one.
// This answers exactly what the website's sign-in screen already asks before the password is checked.
export const Route = createFileRoute("/api/public/sign-in-email")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "resolveSignInEmail",
        public: true,
        input: SignInEmailInput,
        output: SignInEmailOutput,
        handler: async ({ input, supabase }) => {
          const typed = input.email.toLowerCase();
          const { data, error } = await supabase.rpc("resolve_login_email", { p_email: typed });
          if (error || typeof data !== "string" || !data) return { email: typed };
          return { email: data.trim().toLowerCase() };
        },
      }),
    ),
  },
});
