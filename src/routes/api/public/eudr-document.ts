import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { EudrDocumentInput, EudrDocumentOutput } from "@/lib/api-schemas/eudr";
import { eudrDocument, requireEudrStaff } from "@/lib/eudr-desk.server";

// One EUDR document for the phone: its traceable batches with their receipts, and the sales taken from it.
export const Route = createFileRoute("/api/public/eudr-document")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getEudrDocument",
        input: EudrDocumentInput,
        output: EudrDocumentOutput,
        handler: async ({ supabase, userId, input }) => {
          const access = await requireEudrStaff(supabase, userId);
          return eudrDocument(supabase, input.documentId, access);
        },
      }),
    ),
  },
});
