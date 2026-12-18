import { createFileRoute } from "@tanstack/react-router";
import Expenses from "@/pages/Expenses";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/expenses")({
  component: () => (
    <ProtectedRoute>
                        <Expenses />
                      </ProtectedRoute>
  ),
});
