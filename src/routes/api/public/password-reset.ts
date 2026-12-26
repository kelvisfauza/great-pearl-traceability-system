import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost, apiPut } from "@/lib/api-route";
import { FinishResetInput, ResetStepOutput, StartResetInput } from "@/lib/api-schemas/password-reset";
import { finishPasswordReset, startPasswordReset } from "@/lib/password-reset.server";

// Asking for a password reset from the phone's sign-in screen. Nobody is signed in, so the person is proven by a
// code sent to the phone saved on their staff record, the answers never say whether an email is an account, and
// nothing changes until an administrator approves.
export const Route = createFileRoute("/api/public/password-reset")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "startPasswordReset",
        public: true,
        input: StartResetInput,
        output: ResetStepOutput,
        handler: ({ input }) => startPasswordReset(input.email),
      }),
      apiPut({
        name: "finishPasswordReset",
        public: true,
        input: FinishResetInput,
        output: ResetStepOutput,
        handler: ({ input }) => finishPasswordReset(input),
      }),
    ),
  },
});
