import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { PartPaymentInput, PartPaymentOutput } from "@/lib/api-schemas/approvals";
import { approverOf } from "@/lib/phone-approvals.server";
import { payPart } from "@/lib/phone-provider-approvals.server";
import { requireActiveStaff } from "@/lib/staff-home.server";

// Paying part of an approved payment, or its balance, from the phone. The website's part-payment service does the
// paying and the recording, asked once as the signed-in Finance approver.
export const Route = createFileRoute("/api/public/approval-part-payment")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "payApprovalPart",
        input: PartPaymentInput,
        output: PartPaymentOutput,
        handler: async ({ input, supabase, userId }) => {
          const staff = await requireActiveStaff(supabase, userId);
          return payPart(supabase, await approverOf(supabase, staff), input);
        },
      }),
    ),
  },
});
