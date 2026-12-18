import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Logistics from "@/pages/v3/Logistics";

export const Route = createFileRoute("/v3/logistics")({
  component: () => (
    <ProtectedRoute><V3Logistics /></ProtectedRoute>
  ),
});
