import { createFileRoute } from "@tanstack/react-router";
import LoanAppeals from "@/pages/admin/LoanAppeals";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/admin/loan-appeals")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <LoanAppeals />
                      </ProtectedRoute>
  ),
});
