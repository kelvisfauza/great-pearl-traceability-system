import { createFileRoute } from "@tanstack/react-router";
import ApplyLeave from "@/pages/ApplyLeave";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/apply-leave")({
  component: () => (
    <ProtectedRoute><ApplyLeave /></ProtectedRoute>
  ),
});
