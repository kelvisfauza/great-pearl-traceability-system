import { createFileRoute } from "@tanstack/react-router";
import PrintQueuePage from "@/pages/PrintQueue";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/print-queue")({
  component: () => (
    <ProtectedRoute><PrintQueuePage /></ProtectedRoute>
  ),
});
