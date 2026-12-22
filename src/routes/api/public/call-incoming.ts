import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { AnswerCallInput, AnswerCallOutput, IncomingCallOutput } from "@/lib/api-schemas/chat";
import { answerCall, incomingCall } from "@/lib/staff-chat.server";

// The call ringing for the signed-in person, and answering it.
export const Route = createFileRoute("/api/public/call-incoming")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getIncomingCall", output: IncomingCallOutput, handler: async ({ supabase, userId }) => incomingCall(supabase, userId) }),
      apiPost({ name: "answerCall", input: AnswerCallInput, output: AnswerCallOutput, handler: async ({ supabase, userId, input }) => answerCall(supabase, userId, input.id, input.ownServers === true) }),
    ),
  },
});
