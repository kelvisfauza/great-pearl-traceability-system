import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2ProcessingDashboard from "@/pages/v2/processing/Dashboard";

export const Route = createFileRoute("/v2/processing")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Processing"]}><V2ProcessingDashboard /></ProtectedRoute>
  ),
});
