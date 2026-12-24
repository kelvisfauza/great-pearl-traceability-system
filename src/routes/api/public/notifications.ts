import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { MarkNoticesReadInput, MarkNoticesReadOutput, NoticesOutput } from "@/lib/api-schemas/notices";
import { listMyNotices, markMyNoticesRead } from "@/lib/notices.server";

// The phone's Notifications list: the caller's own system notifications, and marking them read.
export const Route = createFileRoute("/api/public/notifications")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "listMyNotifications", output: NoticesOutput, handler: async ({ supabase, userId }) => listMyNotices(supabase, userId) }),
      apiPost({ name: "markNotificationsRead", input: MarkNoticesReadInput, output: MarkNoticesReadOutput, handler: async ({ supabase, userId, input }) => markMyNoticesRead(supabase, userId, input.id) }),
    ),
  },
});
