import { createFileRoute } from "@tanstack/react-router";
import ComparisonReport from "@/pages/reports/ComparisonReport";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/comparison")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <ComparisonReport />
                      </ProtectedRoute>
  ),
});
