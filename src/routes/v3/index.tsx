import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Dashboard from "@/pages/v3/Dashboard";

export const Route = createFileRoute("/v3/")({
  component: () => (
    <ProtectedRoute><V3Dashboard /></ProtectedRoute>
  ),
});
