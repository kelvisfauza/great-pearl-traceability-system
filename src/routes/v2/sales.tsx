import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2SalesIndex from "@/pages/v2/sales/Index";

export const Route = createFileRoute("/v2/sales")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Sales Marketing"]}><V2SalesIndex /></ProtectedRoute>
  ),
});
