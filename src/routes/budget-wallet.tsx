import { createFileRoute } from "@tanstack/react-router";
import BudgetWallet from "@/pages/BudgetWallet";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/budget-wallet")({
  component: () => (
    <ProtectedRoute>
                        <BudgetWallet />
                      </ProtectedRoute>
  ),
});
