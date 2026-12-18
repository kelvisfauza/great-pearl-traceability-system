import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2FieldOpsDashboard from "@/pages/v2/field-operations/Dashboard";

export const Route = createFileRoute("/v2/field-operations")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Field Operations"]}><V2FieldOpsDashboard /></ProtectedRoute>
  ),
});
