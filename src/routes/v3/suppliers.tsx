import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V3Suppliers from "@/pages/v3/Suppliers";

export const Route = createFileRoute("/v3/suppliers")({
  component: () => (
    <ProtectedRoute><V3Suppliers /></ProtectedRoute>
  ),
});
