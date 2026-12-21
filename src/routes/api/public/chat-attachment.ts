import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost, apiPut } from "@/lib/api-route";
import { AttachmentLinkInput, AttachmentLinkOutput, FinishAttachmentInput, SendMessageOutput, StartAttachmentInput, StartAttachmentOutput } from "@/lib/api-schemas/chat";
import { chatAttachmentLink, finishChatAttachment, startChatAttachment } from "@/lib/staff-chat.server";

// Photos and documents in a conversation: opening one, and the two steps of sending one from the phone.
export const Route = createFileRoute("/api/public/chat-attachment")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getChatAttachment", input: AttachmentLinkInput, output: AttachmentLinkOutput, handler: async ({ supabase, userId, input }) => chatAttachmentLink(supabase, userId, input.messageId) }),
      apiPost({ name: "startChatAttachment", input: StartAttachmentInput, output: StartAttachmentOutput, handler: async ({ supabase, userId, input }) => startChatAttachment(supabase, userId, input) }),
      apiPut({ name: "sendChatAttachment", input: FinishAttachmentInput, output: SendMessageOutput, handler: async ({ supabase, userId, input }) => finishChatAttachment(supabase, userId, input) }),
    ),
  },
});
