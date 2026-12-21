import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import {
  DispatchAnswer,
  DispatchReportInput,
} from "@/lib/api-schemas/dispatch";
import {
  fileDispatchReport,
  requireDispatchStaff,
} from "@/lib/dispatch.server";

// Filing the store-and-buyer comparison report for one dispatch record.
export const Route = createFileRoute("/api/public/dispatch-report")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "fileDispatchReport",
        input: DispatchReportInput,
        output: DispatchAnswer,
        handler: async ({ supabase, userId, input }) =>
          fileDispatchReport(
            supabase,
            await requireDispatchStaff(supabase, userId),
            input,
          ),
      }),
    ),
  },
});
