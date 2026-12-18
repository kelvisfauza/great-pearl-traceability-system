import { createFileRoute } from "@tanstack/react-router";
import PayslipAccess from "@/pages/PayslipAccess";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/payslip/$id")({
  component: () => (
    <ProtectedRoute><PayslipAccess /></ProtectedRoute>
  ),
});
