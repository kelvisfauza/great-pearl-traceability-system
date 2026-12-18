import { createFileRoute } from "@tanstack/react-router";
import AnalyticsReport from "@/pages/reports/AnalyticsReport";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/analytics")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <AnalyticsReport />
                      </ProtectedRoute>
  ),
});
