import { createFileRoute } from "@tanstack/react-router";
import MyDeductionsPage from "@/pages/v2/MyDeductionsPage";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/my-deductions")({
  component: () => (
    <ProtectedRoute><MyDeductionsPage /></ProtectedRoute>
  ),
});
