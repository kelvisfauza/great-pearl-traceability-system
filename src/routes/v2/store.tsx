import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2CoffeeReceipts from "@/pages/v2/store/CoffeeReceipts";

export const Route = createFileRoute("/v2/store")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Store Management"]}><V2CoffeeReceipts /></ProtectedRoute>
  ),
});
