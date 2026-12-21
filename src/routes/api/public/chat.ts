import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ChatDeskOutput } from "@/lib/api-schemas/chat";
import { chatDesk } from "@/lib/staff-chat.server";

// Messages on the phone: the caller's conversations, the same ones the website's chat shows.
export const Route = createFileRoute("/api/public/chat")({
  server: {
    handlers: apiHandlers(apiGet({ name: "getChatDesk", output: ChatDeskOutput, handler: async ({ supabase, userId }) => chatDesk(supabase, userId) })),
  },
});
