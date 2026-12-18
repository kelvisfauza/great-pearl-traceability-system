import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import Store from "@/pages/Store";

export const Route = createFileRoute("/store")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Store Management"]}>
                        <Store />
                      </ProtectedRoute>
  ),
});
