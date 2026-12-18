import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Production from "@/pages/v3/Production";

export const Route = createFileRoute("/v3/production")({
  component: () => (
    <ProtectedRoute><V3Production /></ProtectedRoute>
  ),
});
