import { createFileRoute } from "@tanstack/react-router";
import LunchAllowances from "@/pages/admin/LunchAllowances";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/lunch-allowances")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin', 'Finance']}>
                        <LunchAllowances />
                      </ProtectedRoute>
  ),
});
