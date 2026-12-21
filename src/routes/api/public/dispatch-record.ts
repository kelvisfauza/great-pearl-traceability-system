import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  DispatchAnswer,
  DispatchRecordInput,
  DispatchReportFormInput,
  DispatchReportFormOutput,
} from "@/lib/api-schemas/dispatch";
import {
  dispatchReportForm,
  recordDispatch,
  requireDispatchStaff,
} from "@/lib/dispatch.server";

// Recording a dispatch from the phone, and reading the record a comparison report is filed for.
export const Route = createFileRoute("/api/public/dispatch-record")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getDispatchReportForm",
        input: DispatchReportFormInput,
        output: DispatchReportFormOutput,
        handler: async ({ supabase, userId, input }) =>
          dispatchReportForm(
            supabase,
            await requireDispatchStaff(supabase, userId),
            input.id,
          ),
      }),
      apiPost({
        name: "recordDispatch",
        input: DispatchRecordInput,
        output: DispatchAnswer,
        handler: async ({ supabase, userId, input }) =>
          recordDispatch(
            supabase,
            await requireDispatchStaff(supabase, userId),
            input,
          ),
      }),
    ),
  },
});
