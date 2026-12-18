import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Store from "@/pages/v3/Store";

export const Route = createFileRoute("/v3/store")({
  component: () => (
    <ProtectedRoute><V3Store /></ProtectedRoute>
  ),
});
