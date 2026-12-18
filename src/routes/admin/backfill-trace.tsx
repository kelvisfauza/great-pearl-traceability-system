import { createFileRoute } from "@tanstack/react-router";
import BackfillTrace from "@/pages/admin/BackfillTrace";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/backfill-trace")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <BackfillTrace />
                      </ProtectedRoute>
  ),
});
