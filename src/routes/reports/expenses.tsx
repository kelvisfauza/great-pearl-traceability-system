import { createFileRoute } from "@tanstack/react-router";
import ExpensesReport from "@/pages/reports/ExpensesReport";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/expenses")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <ExpensesReport />
                      </ProtectedRoute>
  ),
});
