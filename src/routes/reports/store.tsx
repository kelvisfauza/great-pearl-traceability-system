import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import StoreReports from "@/pages/reports/StoreReports";

export const Route = createFileRoute("/reports/store")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <StoreReports />
                      </ProtectedRoute>
  ),
});
