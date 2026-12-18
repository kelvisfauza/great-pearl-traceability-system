import { createFileRoute } from "@tanstack/react-router";
import Approvals from "@/pages/Approvals";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/approvals")({
  component: () => (
    <ProtectedRoute>
                        <Approvals />
                      </ProtectedRoute>
  ),
});
