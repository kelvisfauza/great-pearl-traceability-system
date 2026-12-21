import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ChatThreadInput, ChatThreadOutput, SendMessageInput, SendMessageOutput } from "@/lib/api-schemas/chat";
import { chatThread, sendChatMessage } from "@/lib/staff-chat.server";

// One conversation on the phone: reading it (which marks it read) and sending a message into it.
export const Route = createFileRoute("/api/public/chat-thread")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getChatThread", input: ChatThreadInput, output: ChatThreadOutput, handler: async ({ supabase, userId, input }) => chatThread(supabase, userId, input.id) }),
      apiPost({ name: "sendChatMessage", input: SendMessageInput, output: SendMessageOutput, handler: async ({ supabase, userId, input }) => sendChatMessage(supabase, userId, input) }),
    ),
  },
});
