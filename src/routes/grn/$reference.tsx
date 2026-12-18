import { createFileRoute } from "@tanstack/react-router";
import GRNScanPay from "@/pages/GRNScanPay";
import ProtectedRoute from "@/components/ProtectedRoute";

export const Route = createFileRoute("/grn/$reference")({
  component: () => (
    <ProtectedRoute><GRNScanPay /></ProtectedRoute>
  ),
});
