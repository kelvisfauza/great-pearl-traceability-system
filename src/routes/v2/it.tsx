import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2ITDashboard from "@/pages/v2/it/Dashboard";

export const Route = createFileRoute("/v2/it")({
  component: () => (
    <ProtectedRoute requiredPermissions={["IT Management"]}><V2ITDashboard /></ProtectedRoute>
  ),
});
