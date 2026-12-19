import { createFileRoute } from "@tanstack/react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import ChristmasGifts from "@/pages/ChristmasGifts";

export const Route = createFileRoute("/christmas-gifts")({
  component: () => (
    <ProtectedRoute>
      <ChristmasGifts />
    </ProtectedRoute>
  ),
});
