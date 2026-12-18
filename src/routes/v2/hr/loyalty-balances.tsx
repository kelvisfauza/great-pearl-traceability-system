import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2HRLoyaltyBalances from "@/pages/v2/hr/LoyaltyBalances";

export const Route = createFileRoute("/v2/hr/loyalty-balances")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Human Resources"]}><V2HRLoyaltyBalances /></ProtectedRoute>
  ),
});
