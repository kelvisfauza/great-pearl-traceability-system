import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2EUDRDashboard from "@/pages/v2/eudr/Dashboard";

export const Route = createFileRoute("/v2/eudr")({
  component: () => (
    <ProtectedRoute requiredPermissions={["EUDR Documentation", "Store Management"]}><V2EUDRDashboard /></ProtectedRoute>
  ),
});
