import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2HRAttendance from "@/pages/v2/hr/Attendance";

export const Route = createFileRoute("/v2/hr/attendance")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Human Resources"]}><V2HRAttendance /></ProtectedRoute>
  ),
});
