import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import WalletAudit from "@/pages/admin/WalletAudit";

export const Route = createFileRoute("/admin/wallet-audit")({
  component: () => (
    <ProtectedRoute requiredRoles={['Administrator', 'Super Admin']}>
                        <WalletAudit />
                      </ProtectedRoute>
  ),
});
