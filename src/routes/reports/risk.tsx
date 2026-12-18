import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import RiskReport from "@/pages/reports/RiskReport";

export const Route = createFileRoute("/reports/risk")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <RiskReport />
                      </ProtectedRoute>
  ),
});
