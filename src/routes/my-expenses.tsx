import { createFileRoute } from "@tanstack/react-router";
import MyExpenses from "@/pages/MyExpenses";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/my-expenses")({
  component: () => (
    <ProtectedRoute>
                        <MyExpenses />
                      </ProtectedRoute>
  ),
});
