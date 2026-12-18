import { createFileRoute } from "@tanstack/react-router";
import Milling from "@/pages/Milling";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/milling")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Milling"]}>
                        <Milling />
                      </ProtectedRoute>
  ),
});
