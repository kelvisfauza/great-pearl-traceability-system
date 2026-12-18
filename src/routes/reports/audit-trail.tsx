import { createFileRoute } from "@tanstack/react-router";
import CoffeeAuditTrailReportPage from "@/pages/reports/CoffeeAuditTrailReport";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/audit-trail")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <CoffeeAuditTrailReportPage />
                      </ProtectedRoute>
  ),
});
