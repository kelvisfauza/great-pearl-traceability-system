import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { CallIdInput, RingCallOutput } from "@/lib/api-schemas/chat";
import { ringCallPhones } from "@/lib/staff-chat.server";

// Rings the colleague's closed or locked phone for a call placed on the website, which saves its own call.
// Asked again once that caller has given up, it stops the phone ringing. Only the caller may ask; who is rung comes from the saved call.
export const Route = createFileRoute("/api/public/call-ring")({
  server: {
    handlers: apiHandlers(apiPost({ name: "ringCallPhones", input: CallIdInput, output: RingCallOutput, handler: async ({ supabase, userId, input }) => ringCallPhones(supabase, userId, input.id) })),
  },
});
