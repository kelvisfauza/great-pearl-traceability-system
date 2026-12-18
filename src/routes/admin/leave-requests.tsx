import { createFileRoute } from "@tanstack/react-router";
import LeaveRequests from "@/pages/admin/LeaveRequests";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/leave-requests")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <LeaveRequests />
                      </ProtectedRoute>
  ),
});
