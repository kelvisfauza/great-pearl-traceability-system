import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  ScanDeskInput,
  ScanDeskOutput,
  StartScanInput,
  StartScanOutput,
} from "@/lib/api-schemas/dispatch";
import { scanDesk, startScan } from "@/lib/scans.server";

// Scanned documents on a clearance form, dispatch record, dispatch report or sale: what is attached, and a
// one-time address to upload a new one to.
export const Route = createFileRoute("/api/public/scans")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getScans",
        input: ScanDeskInput,
        output: ScanDeskOutput,
        handler: async ({ supabase, userId, input }) =>
          scanDesk(supabase, userId, input.target, input.id),
      }),
      apiPost({
        name: "startScan",
        input: StartScanInput,
        output: StartScanOutput,
        handler: async ({ supabase, userId, input }) =>
          startScan(supabase, userId, input),
      }),
    ),
  },
});
