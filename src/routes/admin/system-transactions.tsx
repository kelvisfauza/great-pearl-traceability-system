import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import SystemTransactions from "@/pages/admin/SystemTransactions";

export const Route = createFileRoute("/admin/system-transactions")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <SystemTransactions />
                      </ProtectedRoute>
  ),
});
