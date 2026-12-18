import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import SalesMarketing from "@/pages/SalesMarketing";

export const Route = createFileRoute("/sales-marketing")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Sales Marketing"]}>
                        <SalesMarketing />
                      </ProtectedRoute>
  ),
});
