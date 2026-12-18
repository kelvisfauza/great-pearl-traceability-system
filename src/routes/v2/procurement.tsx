import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2ProcurementDashboard from "@/pages/v2/procurement/Dashboard";

export const Route = createFileRoute("/v2/procurement")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Procurement"]}><V2ProcurementDashboard /></ProtectedRoute>
  ),
});
