import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2HRPayroll from "@/pages/v2/hr/Payroll";

export const Route = createFileRoute("/v2/hr/payroll")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Human Resources"]} requiredRoles={["Administrator", "Super Admin"]}><V2HRPayroll /></ProtectedRoute>
  ),
});
