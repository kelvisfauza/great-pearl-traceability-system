import { createFileRoute } from "@tanstack/react-router";
import PermissionManagement from "@/pages/PermissionManagement";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/permissions")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Permissions Management"]}>
                        <PermissionManagement />
                      </ProtectedRoute>
  ),
});
