import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Receiving from "@/pages/v3/Receiving";

export const Route = createFileRoute("/v3/receiving")({
  component: () => (
    <ProtectedRoute><V3Receiving /></ProtectedRoute>
  ),
});
