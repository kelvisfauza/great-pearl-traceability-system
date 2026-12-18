import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import UserStatement from "@/pages/admin/UserStatement";

export const Route = createFileRoute("/admin/user-statement")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <UserStatement />
                      </ProtectedRoute>
  ),
});
