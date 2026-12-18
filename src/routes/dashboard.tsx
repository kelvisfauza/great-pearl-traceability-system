import { createFileRoute } from "@tanstack/react-router";
import Index from "@/pages/Index";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/dashboard")({
  component: () => (
    <ProtectedRoute><Index /></ProtectedRoute>
  ),
});
