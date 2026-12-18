import { createFileRoute } from "@tanstack/react-router";
import VerifyDevice from "@/pages/VerifyDevice";

export const Route = createFileRoute("/verify-device")({
  component: VerifyDevice,
});
