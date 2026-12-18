import { createFileRoute } from "@tanstack/react-router";
import CoffeeBookings from "@/pages/CoffeeBookings";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/coffee-bookings")({
  component: () => (
    <ProtectedRoute requiredRoles={["Administrator", "Super Admin"]}>
                        <CoffeeBookings />
                      </ProtectedRoute>
  ),
});
