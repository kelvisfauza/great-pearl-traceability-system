import { createFileRoute } from "@tanstack/react-router";
import MobileQualityFormScanner from "@/pages/MobileQualityFormScanner";

export const Route = createFileRoute("/scan-qa/$sessionId")({
  component: MobileQualityFormScanner,
});
