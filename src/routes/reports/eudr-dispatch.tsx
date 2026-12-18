import { createFileRoute } from "@tanstack/react-router";
import EUDRDispatchReports from "@/pages/reports/EUDRDispatchReports";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/eudr-dispatch")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <EUDRDispatchReports />
                      </ProtectedRoute>
  ),
});
