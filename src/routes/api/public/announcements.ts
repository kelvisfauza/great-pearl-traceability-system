import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { AnnouncementDeskOutput, CreateAnnouncementInput, CreateAnnouncementOutput } from "@/lib/api-schemas/announcements";
import { announcementDesk, createAnnouncement } from "@/lib/announcements.server";

// Company announcements from the phone's Notifications screen: who may send one, and sending it as the website does.
export const Route = createFileRoute("/api/public/announcements")({
  server: {
    handlers: apiHandlers(
      apiGet({ name: "getAnnouncementDesk", output: AnnouncementDeskOutput, handler: async ({ supabase, userId }) => announcementDesk(supabase, userId) }),
      apiPost({ name: "createAnnouncement", input: CreateAnnouncementInput, output: CreateAnnouncementOutput, handler: async ({ supabase, userId, input }) => createAnnouncement(supabase, userId, input) }),
    ),
  },
});
