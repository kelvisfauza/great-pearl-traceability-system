import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { CallServersOutput } from "@/lib/api-schemas/chat";
import { callServers } from "@/lib/staff-chat.server";

// The connection details for calls, which the phone keeps ready so that placing or answering a call
// does not wait for them. Staff only; they last a day and say nothing about any person.
export const Route = createFileRoute("/api/public/call-servers")({
  server: {
    handlers: apiHandlers(apiGet({ name: "getCallServers", output: CallServersOutput, handler: async ({ supabase, userId }) => callServers(supabase, userId) })),
  },
});
