import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2MillingDashboard from "@/pages/v2/milling/Dashboard";

export const Route = createFileRoute("/v2/milling")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Milling"]}><V2MillingDashboard /></ProtectedRoute>
  ),
});
