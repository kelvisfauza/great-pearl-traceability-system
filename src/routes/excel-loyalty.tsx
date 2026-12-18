import { createFileRoute } from "@tanstack/react-router";
import ExcelLoyalty from "@/pages/ExcelLoyalty";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/excel-loyalty")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin', 'Managing Director']}>
                        <ExcelLoyalty />
                      </ProtectedRoute>
  ),
});
