import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ChatMediaOutput, ChatThreadInput } from "@/lib/api-schemas/chat";
import { chatMedia } from "@/lib/staff-chat.server";

// The photos, documents and voice notes of one chat on the phone.
export const Route = createFileRoute("/api/public/chat-media")({
  server: {
    handlers: apiHandlers(apiGet({ name: "listChatMedia", input: ChatThreadInput, output: ChatMediaOutput, handler: async ({ supabase, userId, input }) => chatMedia(supabase, userId, input.id) })),
  },
});
