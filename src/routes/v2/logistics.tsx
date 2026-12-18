import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2LogisticsDashboard from "@/pages/v2/logistics/Dashboard";

export const Route = createFileRoute("/v2/logistics")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Logistics"]}><V2LogisticsDashboard /></ProtectedRoute>
  ),
});
