import { createFileRoute } from "@tanstack/react-router";
import DayBookReport from "@/pages/reports/DayBookReport";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/daybook")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <DayBookReport />
                      </ProtectedRoute>
  ),
});
