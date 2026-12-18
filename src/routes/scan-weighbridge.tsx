import { createFileRoute } from "@tanstack/react-router";
import ScanWeighBridge from "@/pages/ScanWeighBridge";

export const Route = createFileRoute("/scan-weighbridge")({
  component: ScanWeighBridge,
});
