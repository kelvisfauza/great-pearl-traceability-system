import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2AssessLot from "@/pages/v2/quality/AssessLot";

export const Route = createFileRoute("/v2/quality/assess/$id")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Quality Control"]}><V2AssessLot /></ProtectedRoute>
  ),
});
