import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3GRNs from "@/pages/v3/GRNs";

export const Route = createFileRoute("/v3/grns")({
  component: () => (
    <ProtectedRoute><V3GRNs /></ProtectedRoute>
  ),
});
