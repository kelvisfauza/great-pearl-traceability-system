import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2HRSalaryAdvances from "@/pages/v2/hr/SalaryAdvances";

export const Route = createFileRoute("/v2/hr/salary-advances")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Human Resources"]} requiredRoles={["Administrator", "Super Admin"]}><V2HRSalaryAdvances /></ProtectedRoute>
  ),
});
