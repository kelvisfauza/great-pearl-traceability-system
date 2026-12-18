import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import YoPaymentsReport from "@/pages/reports/YoPaymentsReport";

export const Route = createFileRoute("/reports/yo-payments")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <YoPaymentsReport />
                      </ProtectedRoute>
  ),
});
