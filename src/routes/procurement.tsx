import { createFileRoute } from "@tanstack/react-router";
import Procurement from "@/pages/Procurement";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/procurement")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Procurement"]}>
                        <Procurement />
                      </ProtectedRoute>
  ),
});
