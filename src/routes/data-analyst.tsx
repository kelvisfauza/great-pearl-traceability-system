import { createFileRoute } from "@tanstack/react-router";
import DataAnalyst from "@/pages/DataAnalyst";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/data-analyst")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Data Analysis"]}>
                        <DataAnalyst />
                      </ProtectedRoute>
  ),
});
