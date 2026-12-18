import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { VerifySignInCodeInput, VerifySignInCodeOutput } from "@/lib/api-schemas/staff-session";
import { callStaffService, tokenEmail } from "@/lib/staff-session.server";

// Checks the code the staff member typed against the one the website's verification service issued.
export const Route = createFileRoute("/api/public/sign-in-code/verify")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "verifySignInCode",
        input: VerifySignInCodeInput,
        output: VerifySignInCodeOutput,
        handler: async ({ input, request }) => {
          const email = tokenEmail(request);
          if (!email) throw apiError(401, "Please sign in again.");
          const { data } = await callStaffService(request, "send-email-verification", {
            email,
            action: "verify_code",
            code: input.code,
          });
          if (data["success"] === true) return { verified: true, message: null };
          const message = typeof data["error"] === "string" ? data["error"] : null;
          return { verified: false, message: message ?? "The code could not be checked. Please try again." };
        },
      }),
    ),
  },
});
