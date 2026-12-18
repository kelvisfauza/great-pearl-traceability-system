import { createFileRoute } from "@tanstack/react-router";
import Inventory from "@/pages/Inventory";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/inventory")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Inventory"]}>
                        <Inventory />
                      </ProtectedRoute>
  ),
});
