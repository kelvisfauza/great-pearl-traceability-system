import { createFileRoute } from "@tanstack/react-router";
import OperationalReports from "@/pages/OperationalReports";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/operational-reports")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Operational Reports"]}>
                        <OperationalReports />
                      </ProtectedRoute>
  ),
});
