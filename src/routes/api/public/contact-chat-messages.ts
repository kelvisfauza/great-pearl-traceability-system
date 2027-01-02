import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { ContactChatKey, ContactChatOutput } from "@/lib/api-schemas/contact-chat";
import { readContactChat } from "@/lib/contact-chat.server";

// Reads one Contact us conversation for the visitor who holds its private key. A POST, so the key travels in
// the body and never in an address that could be logged.
export const Route = createFileRoute("/api/public/contact-chat-messages")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "readContactChat",
        public: true,
        input: ContactChatKey,
        output: ContactChatOutput,
        handler: ({ input }) => readContactChat(input),
      }),
    ),
  },
});
