import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2HRAirtime from "@/pages/v2/hr/Airtime";

export const Route = createFileRoute("/v2/hr/airtime")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Human Resources"]} requiredRoles={["Administrator", "Super Admin"]}><V2HRAirtime /></ProtectedRoute>
  ),
});
