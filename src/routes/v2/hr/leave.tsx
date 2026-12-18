import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2HRLeaveManagement from "@/pages/v2/hr/LeaveManagement";

export const Route = createFileRoute("/v2/hr/leave")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Human Resources"]}><V2HRLeaveManagement /></ProtectedRoute>
  ),
});
