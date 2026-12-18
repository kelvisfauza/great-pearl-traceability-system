import { createFileRoute } from "@tanstack/react-router";
import FinanceReport from "@/pages/reports/FinanceReport";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/finance")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <FinanceReport />
                      </ProtectedRoute>
  ),
});
