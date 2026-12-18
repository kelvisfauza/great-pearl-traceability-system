import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2HRPerDiem from "@/pages/v2/hr/PerDiem";

export const Route = createFileRoute("/v2/hr/per-diem")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Human Resources"]} requiredRoles={["Administrator", "Super Admin"]}><V2HRPerDiem /></ProtectedRoute>
  ),
});
