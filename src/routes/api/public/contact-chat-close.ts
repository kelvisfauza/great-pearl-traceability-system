import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { CloseContactChatInput, CloseContactChatOutput } from "@/lib/api-schemas/contact-chat";
import { closeContactChat } from "@/lib/contact-chat.server";

// An administrator ends a Contact us conversation from the shared inbox. The caller must be signed in, and the
// database refuses anyone who is not an administrator; the visitor is then emailed what the chat was about.
export const Route = createFileRoute("/api/public/contact-chat-close")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "closeContactChat",
        input: CloseContactChatInput,
        output: CloseContactChatOutput,
        handler: ({ input, supabase }) => closeContactChat(supabase, input),
      }),
    ),
  },
});
