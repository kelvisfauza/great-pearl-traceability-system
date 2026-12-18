import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2FinanceDashboard from "@/pages/v2/finance/Dashboard";

export const Route = createFileRoute("/v2/finance")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Finance"]}><V2FinanceDashboard /></ProtectedRoute>
  ),
});
