import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Compliance from "@/pages/v3/Compliance";

export const Route = createFileRoute("/v3/compliance")({
  component: () => (
    <ProtectedRoute><V3Compliance /></ProtectedRoute>
  ),
});
