import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import ReconciliationReport from "@/pages/reports/ReconciliationReport";

export const Route = createFileRoute("/reports/reconciliation")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <ReconciliationReport />
                      </ProtectedRoute>
  ),
});
