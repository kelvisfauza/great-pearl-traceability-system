import { createFileRoute } from "@tanstack/react-router";
import ITDepartment from "@/pages/ITDepartment";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/it-department")({
  component: () => (
    <ProtectedRoute requiredPermissions={["IT Management"]}>
                        <ITDepartment />
                      </ProtectedRoute>
  ),
});
