import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { SendSignInCodeOutput } from "@/lib/api-schemas/staff-session";
import { callStaffService, tokenEmail } from "@/lib/staff-session.server";

// Sends the sign-in verification code through the same service as the website: text message first, email if
// that fails. The service only sends to the signed-in caller's own account.
export const Route = createFileRoute("/api/public/sign-in-code")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sendSignInCode",
        output: SendSignInCodeOutput,
        handler: async ({ request }) => {
          const email = tokenEmail(request);
          if (!email) throw apiError(401, "Please sign in again.");
          const { ok, data } = await callStaffService(request, "send-email-verification", {
            email,
            action: "send_code",
          });
          const sent = ok && data["success"] === true;
          return { sent, sentToPhone: sent && data["smsSent"] === true };
        },
      }),
    ),
  },
});
