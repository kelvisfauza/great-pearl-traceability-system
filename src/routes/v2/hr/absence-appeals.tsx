import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2HRAbsenceAppeals from "@/pages/v2/hr/AbsenceAppeals";

export const Route = createFileRoute("/v2/hr/absence-appeals")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Human Resources"]}><V2HRAbsenceAppeals /></ProtectedRoute>
  ),
});
