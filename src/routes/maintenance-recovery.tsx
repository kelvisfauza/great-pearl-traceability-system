import { createFileRoute } from "@tanstack/react-router";
import MaintenanceRecovery from "@/pages/MaintenanceRecovery";

export const Route = createFileRoute("/maintenance-recovery")({
  component: MaintenanceRecovery,
});
