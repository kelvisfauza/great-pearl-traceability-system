import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import QualityControl from "@/pages/QualityControl";

export const Route = createFileRoute("/quality-control")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Quality Control", "Store Management"]}>
                        <QualityControl />
                      </ProtectedRoute>
  ),
});
