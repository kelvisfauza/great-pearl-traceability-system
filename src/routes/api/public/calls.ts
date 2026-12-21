import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { CallDeskOutput, PlaceCallInput, PlaceCallOutput } from "@/lib/api-schemas/chat";
import { callDesk, placeCall } from "@/lib/staff-chat.server";

// Voice and video calls on the phone: the caller's recent calls, and starting a call to a colleague.
export const Route = createFileRoute("/api/public/calls")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getCallDesk", output: CallDeskOutput, handler: async ({ supabase, userId }) => callDesk(supabase, userId) }),
      apiPost({ name: "placeCall", input: PlaceCallInput, output: PlaceCallOutput, handler: async ({ supabase, userId, input }) => placeCall(supabase, userId, input.userId, new Date(), input.video === true) }),
    ),
  },
});
