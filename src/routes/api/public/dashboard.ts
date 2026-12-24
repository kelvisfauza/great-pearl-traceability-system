import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { DashboardOutput } from "@/lib/api-schemas/dashboard";
import { dashboard } from "@/lib/dashboard.server";
import { viewOnlyRequest } from "@/lib/viewOnly";

// The phone Dashboard: today's, the week's and the month's purchases. Staff without Dashboard access are refused.
export const Route = createFileRoute("/api/public/dashboard")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getDashboard",
        output: DashboardOutput,
        handler: ({ supabase, userId, request }) => dashboard(supabase, userId, new Date(), viewOnlyRequest(request)),
      }),
    ),
  },
});
