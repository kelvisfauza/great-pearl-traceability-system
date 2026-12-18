import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import UserDailyReports from "@/pages/UserDailyReports";

export const Route = createFileRoute("/user-daily-reports")({
  component: () => (
    <ProtectedRoute>
                        <UserDailyReports />
                      </ProtectedRoute>
  ),
});
