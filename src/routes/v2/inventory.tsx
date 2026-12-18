import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import V2InventoryIndex from "@/pages/v2/inventory/Index";

export const Route = createFileRoute("/v2/inventory")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Inventory", "Store Management"]}><V2InventoryIndex /></ProtectedRoute>
  ),
});
