import { createFileRoute } from "@tanstack/react-router";
import EntraDirectory from "@/pages/admin/EntraDirectory";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/microsoft-365")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <EntraDirectory />
                      </ProtectedRoute>
  ),
});
