import { createFileRoute } from "@tanstack/react-router";
import FieldOperationsReport from "@/pages/reports/FieldOperationsReport";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/field-operations")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <FieldOperationsReport />
                      </ProtectedRoute>
  ),
});
