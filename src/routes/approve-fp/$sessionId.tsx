import { createFileRoute } from "@tanstack/react-router";
import MobileApprovalConfirm from "@/pages/MobileApprovalConfirm";

export const Route = createFileRoute("/approve-fp/$sessionId")({
  component: MobileApprovalConfirm,
});
