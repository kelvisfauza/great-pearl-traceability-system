import { createFileRoute } from "@tanstack/react-router";
import ExecutiveDashboard from "@/pages/reports/ExecutiveDashboard";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/executive")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <ExecutiveDashboard />
                      </ProtectedRoute>
  ),
});
