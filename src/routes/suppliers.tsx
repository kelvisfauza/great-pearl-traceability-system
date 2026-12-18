import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import Suppliers from "@/pages/Suppliers";

export const Route = createFileRoute("/suppliers")({
  component: () => (
    <ProtectedRoute>
                        <Suppliers />
                      </ProtectedRoute>
  ),
});
