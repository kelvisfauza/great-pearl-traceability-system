import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ChatSummaryOutput } from "@/lib/api-schemas/chat";
import { chatSummary } from "@/lib/staff-chat.server";

// The number of unread messages, for the phone's home screen and its new-message alert.
export const Route = createFileRoute("/api/public/chat-summary")({
  server: {
    handlers: apiHandlers(apiGet({ name: "getChatSummary", output: ChatSummaryOutput, handler: async ({ supabase, userId }) => chatSummary(supabase, userId) })),
  },
});
