import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { SupplierReminderInput, SupplierReminderOutput } from "@/lib/api-schemas/procurement";
import { requireProcurementStaff } from "@/lib/procurement-desk.server";
import { sendSupplierReminder } from "@/lib/procurement-reminder.server";

// A reminder text to one supplier from the phone's Procurement follow-ups. Staff without Procurement access
// are refused; the existing text service then decides whether this caller may send it.
export const Route = createFileRoute("/api/public/procurement-reminder")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sendSupplierReminder",
        input: SupplierReminderInput,
        output: SupplierReminderOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireProcurementStaff(supabase, userId);
          return sendSupplierReminder(supabase, input);
        },
      }),
    ),
  },
});
