import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Quality from "@/pages/v3/Quality";

export const Route = createFileRoute("/v3/quality")({
  component: () => (
    <ProtectedRoute><V3Quality /></ProtectedRoute>
  ),
});
