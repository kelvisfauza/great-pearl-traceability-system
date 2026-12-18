import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import Treasury from "@/pages/admin/Treasury";

export const Route = createFileRoute("/admin/treasury")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <Treasury />
                      </ProtectedRoute>
  ),
});
