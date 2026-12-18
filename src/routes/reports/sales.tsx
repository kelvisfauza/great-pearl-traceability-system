import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import SalesReports from "@/pages/reports/SalesReports";

export const Route = createFileRoute("/reports/sales")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <SalesReports />
                      </ProtectedRoute>
  ),
});
