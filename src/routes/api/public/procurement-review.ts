import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ProcurementReviewOutput } from "@/lib/api-schemas/review";
import { procurementReview, requireProcurementReviewer } from "@/lib/procurement-review.server";

// The phone Procurement Review screen: the money requests in front of Procurement and the decisions made. View-only;
// staff who do not review for Procurement are refused outright rather than shown an empty queue.
export const Route = createFileRoute("/api/public/procurement-review")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getProcurementReview",
        output: ProcurementReviewOutput,
        handler: async ({ supabase, userId }) => {
          await requireProcurementReviewer(supabase, userId);
          return procurementReview(supabase);
        },
      }),
    ),
  },
});
