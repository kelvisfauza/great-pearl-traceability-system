import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2HRTimeDeductions from "@/pages/v2/hr/TimeDeductions";

export const Route = createFileRoute("/v2/hr/time-deductions")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Human Resources"]} requiredRoles={["Administrator", "Super Admin"]}><V2HRTimeDeductions /></ProtectedRoute>
  ),
});
