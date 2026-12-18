import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import UserActivityReport from "@/pages/reports/UserActivityReport";

export const Route = createFileRoute("/reports/user-activity")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <UserActivityReport />
                      </ProtectedRoute>
  ),
});
