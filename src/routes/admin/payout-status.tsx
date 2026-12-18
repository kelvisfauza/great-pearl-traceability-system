import { createFileRoute } from "@tanstack/react-router";
import PayoutStatus from "@/pages/admin/PayoutStatus";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/payout-status")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin', 'Finance']}>
                        <PayoutStatus />
                      </ProtectedRoute>
  ),
});
