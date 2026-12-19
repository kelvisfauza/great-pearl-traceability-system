import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ProcurementReviewOutput, ReviewDecisionInput, ReviewDecisionOutput } from "@/lib/api-schemas/review";
import { decideProcurementReview, procurementReview, requireProcurementReviewer } from "@/lib/procurement-review.server";

// The phone Procurement Review screen: the money requests in front of Procurement, the decisions made, and clearing
// or rejecting one through the website's own review routine. Staff who do not review for Procurement are refused
// outright rather than shown an empty queue.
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
      apiPost({
        name: "decideProcurementReview",
        input: ReviewDecisionInput,
        output: ReviewDecisionOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireProcurementReviewer(supabase, userId);
          return decideProcurementReview(supabase, input);
        },
      }),
    ),
  },
});
