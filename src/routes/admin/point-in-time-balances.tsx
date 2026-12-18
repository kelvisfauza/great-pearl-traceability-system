import { createFileRoute } from "@tanstack/react-router";
import PointInTimeBalances from "@/pages/admin/PointInTimeBalances";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/point-in-time-balances")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <PointInTimeBalances />
                      </ProtectedRoute>
  ),
});
