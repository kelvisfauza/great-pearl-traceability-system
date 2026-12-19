import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { MillingHullingInput, MillingRightsOutput, MillingSavedOutput } from "@/lib/api-schemas/milling";
import { requireMillingStaff } from "@/lib/milling-desk.server";
import { millingRights, recordHulling } from "@/lib/milling-record.server";

// Recording hulling from the phone, and what the caller may record. The save runs as the caller, so the
// saved records' own rules refuse staff who may only view Milling.
export const Route = createFileRoute("/api/public/milling-hulling")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMillingRights",
        output: MillingRightsOutput,
        handler: async ({ supabase, userId }) => {
          await requireMillingStaff(supabase, userId);
          return millingRights(supabase);
        },
      }),
      apiPost({
        name: "recordMillingHulling",
        input: MillingHullingInput,
        output: MillingSavedOutput,
        handler: async ({ supabase, userId, input }) => {
          const staff = await requireMillingStaff(supabase, userId);
          return recordHulling(supabase, staff, input);
        },
      }),
    ),
  },
});
