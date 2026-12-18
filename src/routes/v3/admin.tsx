import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Admin from "@/pages/v3/Admin";

export const Route = createFileRoute("/v3/admin")({
  component: () => (
    <ProtectedRoute><V3Admin /></ProtectedRoute>
  ),
});
