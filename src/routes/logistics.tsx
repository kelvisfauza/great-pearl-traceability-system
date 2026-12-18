import { createFileRoute } from "@tanstack/react-router";
import Logistics from "@/pages/Logistics";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/logistics")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Logistics"]}>
                        <Logistics />
                      </ProtectedRoute>
  ),
});
