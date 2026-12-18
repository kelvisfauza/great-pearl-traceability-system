import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2HRDashboard from "@/pages/v2/hr/Dashboard";

export const Route = createFileRoute("/v2/hr/")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Human Resources"]}><V2HRDashboard /></ProtectedRoute>
  ),
});
