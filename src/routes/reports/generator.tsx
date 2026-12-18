import { createFileRoute } from "@tanstack/react-router";
import GenerateReport from "@/pages/reports/GenerateReport";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/generator")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <GenerateReport />
                      </ProtectedRoute>
  ),
});
