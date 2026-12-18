import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import Reports from "@/pages/Reports";

export const Route = createFileRoute("/reports/")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <Reports />
                      </ProtectedRoute>
  ),
});
