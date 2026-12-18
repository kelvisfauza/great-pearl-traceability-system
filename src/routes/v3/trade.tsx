import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Trade from "@/pages/v3/Trade";

export const Route = createFileRoute("/v3/trade")({
  component: () => (
    <ProtectedRoute><V3Trade /></ProtectedRoute>
  ),
});
