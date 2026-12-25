import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ChatSearchInput, ChatSearchOutput } from "@/lib/api-schemas/chat";
import { searchChat } from "@/lib/staff-chat.server";

// Finding a written message inside one chat on the phone.
export const Route = createFileRoute("/api/public/chat-search")({
  server: {
    handlers: apiHandlers(apiGet({ name: "searchChat", input: ChatSearchInput, output: ChatSearchOutput, handler: async ({ supabase, userId, input }) => searchChat(supabase, userId, input) })),
  },
});
