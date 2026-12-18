import { createFileRoute } from "@tanstack/react-router";
import ComparisonCharts from "@/pages/reports/ComparisonCharts";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/comparison-charts")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <ComparisonCharts />
                      </ProtectedRoute>
  ),
});
