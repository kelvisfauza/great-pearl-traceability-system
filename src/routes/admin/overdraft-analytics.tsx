import { createFileRoute } from "@tanstack/react-router";
import OverdraftAnalytics from "@/pages/admin/OverdraftAnalytics";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/overdraft-analytics")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <OverdraftAnalytics />
                      </ProtectedRoute>
  ),
});
