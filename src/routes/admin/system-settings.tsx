import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import SystemSettings from "@/pages/admin/SystemSettings";

export const Route = createFileRoute("/admin/system-settings")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <SystemSettings />
                      </ProtectedRoute>
  ),
});
