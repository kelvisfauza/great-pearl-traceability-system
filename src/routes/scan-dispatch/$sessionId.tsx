import { createFileRoute } from "@tanstack/react-router";
import MobileDispatchFormScanner from "@/pages/MobileDispatchFormScanner";

export const Route = createFileRoute("/scan-dispatch/$sessionId")({
  component: MobileDispatchFormScanner,
});
