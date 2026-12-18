import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Finance from "@/pages/v3/Finance";

export const Route = createFileRoute("/v3/finance")({
  component: () => (
    <ProtectedRoute><V3Finance /></ProtectedRoute>
  ),
});
