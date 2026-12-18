import { createFileRoute } from "@tanstack/react-router";
import AdminInitiateWithdrawal from "@/pages/admin/AdminInitiateWithdrawal";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/initiate-withdrawal")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <AdminInitiateWithdrawal />
                      </ProtectedRoute>
  ),
});
