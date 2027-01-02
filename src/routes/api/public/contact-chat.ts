import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost, apiPut } from "@/lib/api-route";
import { ContactChatOutput, ContactHelpOutput, SendContactChatInput, StartContactChatInput } from "@/lib/api-schemas/contact-chat";
import { sendContactChatMessage, startContactChat } from "@/lib/contact-chat.server";
import { QUICK_QUESTIONS } from "@/lib/contactChat";

// Contact us from the sign-in screens of the website and the phone app. Nobody is signed in: the answers hold
// only the visitor's own conversation, reached with the private key their device was given when it started, and
// a new conversation is capped per network address and per email. The assistant answers first from the saved
// answers; administrators are told (notification and email, never a text) when a person is needed, and the
// visitor never chooses who receives anything.
export const Route = createFileRoute("/api/public/contact-chat")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getContactHelp",
        public: true,
        output: ContactHelpOutput,
        handler: () => ({ questions: QUICK_QUESTIONS }),
      }),
      apiPost({
        name: "startContactChat",
        public: true,
        input: StartContactChatInput,
        output: ContactChatOutput,
        handler: ({ input, request }) => startContactChat(input, request),
      }),
      apiPut({
        name: "sendContactChatMessage",
        public: true,
        input: SendContactChatInput,
        output: ContactChatOutput,
        handler: ({ input }) => sendContactChatMessage(input),
      }),
    ),
  },
});
