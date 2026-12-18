import { createFileRoute } from "@tanstack/react-router";
import LoanPortfolioReport from "@/pages/reports/LoanPortfolioReport";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/loans")({
  component: () => (
    <ProtectedRoute requiredRoles={['Manager', 'Administrator', 'Super Admin']}>
                        <LoanPortfolioReport />
                      </ProtectedRoute>
  ),
});
