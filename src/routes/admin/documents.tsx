import { createFileRoute } from "@tanstack/react-router";
import DocumentManager from "@/pages/admin/DocumentManager";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/documents")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <DocumentManager />
                      </ProtectedRoute>
  ),
});
