import { createFileRoute } from "@tanstack/react-router";

import { apiDelete, apiHandlers, apiPost } from "@/lib/api-route";
import { DeleteMessageInput, DeleteMessageOutput, ReactInput, ReactOutput } from "@/lib/api-schemas/chat";
import { deleteChatMessage, reactToMessage } from "@/lib/staff-chat.server";

// One message on the phone: giving it a reaction, and deleting it for oneself or, as its sender, for everyone.
export const Route = createFileRoute("/api/public/chat-message")({
  server: {
    handlers: apiHandlers(
      apiPost({ name: "reactToMessage", input: ReactInput, output: ReactOutput, handler: async ({ supabase, userId, input }) => reactToMessage(supabase, userId, input) }),
      apiDelete({ name: "deleteChatMessage", input: DeleteMessageInput, output: DeleteMessageOutput, handler: async ({ supabase, userId, input }) => deleteChatMessage(supabase, userId, input) }),
    ),
  },
});
