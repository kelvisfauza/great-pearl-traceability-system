import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ChatPeopleInput, ChatPeopleOutput, OpenChatInput, OpenChatOutput } from "@/lib/api-schemas/chat";
import { chatPeople, openChat } from "@/lib/staff-chat.server";

// The colleagues a person can message or call from the phone, and opening the private conversation with one.
export const Route = createFileRoute("/api/public/chat-people")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "listChatPeople", input: ChatPeopleInput, output: ChatPeopleOutput, handler: async ({ supabase, userId, input }) => chatPeople(supabase, userId, input.search) }),
      apiPost({ name: "openChat", input: OpenChatInput, output: OpenChatOutput, handler: async ({ supabase, userId, input }) => openChat(supabase, userId, input.userId) }),
    ),
  },
});
