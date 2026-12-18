import { createFileRoute } from "@tanstack/react-router";
import OverdraftAdmin from "@/pages/admin/OverdraftAdmin";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/overdraft")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <OverdraftAdmin />
                      </ProtectedRoute>
  ),
});
