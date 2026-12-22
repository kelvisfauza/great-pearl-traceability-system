import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { CallReachInput, CallReachOutput } from "@/lib/api-schemas/chat";
import { callReachFor } from "@/lib/staff-chat.server";

// Whether a colleague can be rung right now, for a caller who has not placed the call yet (the website asks
// before it rings). It answers one word and, when offline, the words to show; never where or on what device.
export const Route = createFileRoute("/api/public/call-reach")({
  server: {
    handlers: apiHandlers(
      apiPost({ name: "getCallReach", input: CallReachInput, output: CallReachOutput, handler: async ({ supabase, userId, input }) => callReachFor(supabase, userId, input.userId) }),
    ),
  },
});
