import { createFileRoute } from "@tanstack/react-router";
import HumanResources from "@/pages/HumanResources";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/human-resources")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Human Resources"]}>
                        <HumanResources />
                      </ProtectedRoute>
  ),
});
