import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import {
  DispatchAnswer,
  FinishScanInput,
  OpenScanInput,
  OpenScanOutput,
} from "@/lib/api-schemas/dispatch";
import { finishScan, openScan } from "@/lib/scans.server";

// Linking an uploaded scan to its record, and opening an attached document.
export const Route = createFileRoute("/api/public/scan-file")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "openScan",
        input: OpenScanInput,
        output: OpenScanOutput,
        handler: async ({ supabase, userId, input }) =>
          openScan(supabase, userId, input.target, input.id, input.index),
      }),
      apiPost({
        name: "attachScan",
        input: FinishScanInput,
        output: DispatchAnswer,
        handler: async ({ supabase, userId, input }) =>
          finishScan(supabase, userId, input),
      }),
    ),
  },
});
