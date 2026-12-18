import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2AdminDashboard from "@/pages/v2/admin/Dashboard";

export const Route = createFileRoute("/v2/admin")({
  component: () => (
    <ProtectedRoute requiredRoles={["Administrator", "Super Admin"]}><V2AdminDashboard /></ProtectedRoute>
  ),
});
