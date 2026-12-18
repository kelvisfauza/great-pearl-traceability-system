import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import Vault from "@/pages/Vault";

export const Route = createFileRoute("/vault")({
  component: () => (
    <ProtectedRoute>
                        <Vault />
                      </ProtectedRoute>
  ),
});
