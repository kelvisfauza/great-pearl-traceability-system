import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2QualityDepartment from "@/pages/v2/quality/QualityDepartment";

export const Route = createFileRoute("/v2/quality/")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Quality Control"]}><V2QualityDepartment /></ProtectedRoute>
  ),
});
