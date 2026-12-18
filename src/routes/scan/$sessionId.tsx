import { createFileRoute } from "@tanstack/react-router";
import MobileGrnScanner from "@/pages/MobileGrnScanner";

export const Route = createFileRoute("/scan/$sessionId")({
  component: MobileGrnScanner,
});
