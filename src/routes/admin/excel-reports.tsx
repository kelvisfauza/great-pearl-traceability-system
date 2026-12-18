import { createFileRoute } from "@tanstack/react-router";
import ExcelReports from "@/pages/admin/ExcelReports";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/excel-reports")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin', 'Manager']}>
                        <ExcelReports />
                      </ProtectedRoute>
  ),
});
