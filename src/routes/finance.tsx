import { createFileRoute } from "@tanstack/react-router";
import Finance from "@/pages/Finance";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/finance")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Finance"]}>
                        <Finance />
                      </ProtectedRoute>
  ),
});
