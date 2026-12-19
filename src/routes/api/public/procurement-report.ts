import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { DailyReportEntry, DailyReportOutput, SaveDailyReportOutput } from "@/lib/api-schemas/procurement";
import { requireProcurementStaff } from "@/lib/procurement-desk.server";
import { dailyReport, saveDailyReport } from "@/lib/procurement-report.server";

// The daily procurement report on the phone: the caller's own report for today, and filing or updating it.
// Staff without Procurement access are refused.
export const Route = createFileRoute("/api/public/procurement-report")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getDailyProcurementReport",
        output: DailyReportOutput,
        handler: async ({ supabase, userId }) => {
          const employee = await requireProcurementStaff(supabase, userId);
          return dailyReport(supabase, employee);
        },
      }),
      apiPost({
        name: "saveDailyProcurementReport",
        input: DailyReportEntry,
        output: SaveDailyReportOutput,
        handler: async ({ supabase, userId, input }) => {
          const employee = await requireProcurementStaff(supabase, userId);
          return saveDailyReport(supabase, employee, input);
        },
      }),
    ),
  },
});
