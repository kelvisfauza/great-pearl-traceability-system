import { createFileRoute } from "@tanstack/react-router";
import PaymentTracker from "@/pages/PaymentTracker";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/payment-tracker")({
  component: () => (
    <ProtectedRoute>
                        <PaymentTracker />
                      </ProtectedRoute>
  ),
});
