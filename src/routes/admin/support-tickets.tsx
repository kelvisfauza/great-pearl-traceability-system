import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import SupportTickets from "@/pages/admin/SupportTickets";

export const Route = createFileRoute("/admin/support-tickets")({
  component: () => (
    <ProtectedRoute>
                        <SupportTickets />
                      </ProtectedRoute>
  ),
});
