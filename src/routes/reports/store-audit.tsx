import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import StoreAuditComparison from "@/pages/reports/StoreAuditComparison";

export const Route = createFileRoute("/reports/store-audit")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <StoreAuditComparison />
                      </ProtectedRoute>
  ),
});
