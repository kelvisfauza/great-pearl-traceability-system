import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import WholeBusinessReport from "@/pages/reports/WholeBusinessReport";

export const Route = createFileRoute("/reports/whole-business")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <WholeBusinessReport />
                      </ProtectedRoute>
  ),
});
