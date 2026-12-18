import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2AnalyticsDashboard from "@/pages/v2/analytics/Dashboard";

export const Route = createFileRoute("/v2/analytics")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Data Analysis"]}><V2AnalyticsDashboard /></ProtectedRoute>
  ),
});
