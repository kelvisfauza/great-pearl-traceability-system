import { createFileRoute } from "@tanstack/react-router";
import ProcurementReview from "@/pages/ProcurementReview";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/procurement-review")({
  component: () => (
    <ProtectedRoute requiredPermissions={["Procurement"]}>
                        <ProcurementReview />
                      </ProtectedRoute>
  ),
});
