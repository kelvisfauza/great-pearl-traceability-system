import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import QuickLoans from "@/pages/QuickLoans";
import VaultGate from "@/components/vault/VaultGate";

export const Route = createFileRoute("/quick-loans")({
  component: () => (
    <ProtectedRoute>
                        <VaultGate title="Loans & Salary Advances">
                          <QuickLoans />
                        </VaultGate>
                      </ProtectedRoute>
  ),
});
