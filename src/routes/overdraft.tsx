import { createFileRoute } from "@tanstack/react-router";
import Overdraft from "@/pages/Overdraft";
import ProtectedRoute from "@/components/ProtectedRoute";
import VaultGate from "@/components/vault/VaultGate";

export const Route = createFileRoute("/overdraft")({
  component: () => (
    <ProtectedRoute>
                        <VaultGate title="Overdraft">
                          <Overdraft />
                        </VaultGate>
                      </ProtectedRoute>
  ),
});
