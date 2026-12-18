import { createFileRoute } from "@tanstack/react-router";
import Communications from "@/pages/Communications";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/communications")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin', 'Managing Director']}>
                        <Communications />
                      </ProtectedRoute>
  ),
});
