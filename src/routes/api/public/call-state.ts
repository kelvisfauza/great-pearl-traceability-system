import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { CallIdInput, CallStateOutput, FinishCallInput, FinishCallOutput } from "@/lib/api-schemas/chat";
import { callState, finishCall } from "@/lib/staff-chat.server";

// Whether a call is still going, and closing it (declined, ended or unanswered).
export const Route = createFileRoute("/api/public/call-state")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getCallState", input: CallIdInput, output: CallStateOutput, handler: async ({ supabase, userId, input }) => callState(supabase, userId, input.id) }),
      apiPost({ name: "finishCall", input: FinishCallInput, output: FinishCallOutput, handler: async ({ supabase, userId, input }) => finishCall(supabase, userId, input) }),
    ),
  },
});
