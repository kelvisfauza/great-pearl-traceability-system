import { createFileRoute } from "@tanstack/react-router";
import ConfidentialPLReport from "@/pages/reports/ConfidentialPLReport";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/reports/confidential-pl")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <ConfidentialPLReport />
                      </ProtectedRoute>
  ),
});
