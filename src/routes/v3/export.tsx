import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Export from "@/pages/v3/Export";

export const Route = createFileRoute("/v3/export")({
  component: () => (
    <ProtectedRoute><V3Export /></ProtectedRoute>
  ),
});
