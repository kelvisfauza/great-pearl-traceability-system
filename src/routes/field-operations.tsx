import { createFileRoute } from "@tanstack/react-router";
import FieldOperations from "@/pages/FieldOperations";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/field-operations")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Field Operations"]}>
                        <FieldOperations />
                      </ProtectedRoute>
  ),
});
