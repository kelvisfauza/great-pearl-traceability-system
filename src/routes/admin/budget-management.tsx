import { createFileRoute } from "@tanstack/react-router";
import BudgetManagement from "@/pages/admin/BudgetManagement";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/budget-management")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <BudgetManagement />
                      </ProtectedRoute>
  ),
});
