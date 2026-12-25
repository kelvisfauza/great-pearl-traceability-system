import { createFileRoute } from "@tanstack/react-router";

import { apiDelete, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ChatInfoOutput, ChatMuteInput, ChatMuteOutput, ChatThreadInput, ClearChatOutput } from "@/lib/api-schemas/chat";
import { chatInfo, clearChat, muteChat } from "@/lib/staff-chat.server";

// A chat's details on the phone: who it is with and when they were last seen, muting it, and clearing it for oneself.
export const Route = createFileRoute("/api/public/chat-info")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getChatInfo", input: ChatThreadInput, output: ChatInfoOutput, handler: async ({ supabase, userId, input }) => chatInfo(supabase, userId, input.id) }),
      apiPost({ name: "muteChat", input: ChatMuteInput, output: ChatMuteOutput, handler: async ({ supabase, userId, input }) => muteChat(supabase, userId, input) }),
      apiDelete({ name: "clearChat", input: ChatThreadInput, output: ClearChatOutput, handler: async ({ supabase, userId, input }) => clearChat(supabase, userId, input.id) }),
    ),
  },
});
