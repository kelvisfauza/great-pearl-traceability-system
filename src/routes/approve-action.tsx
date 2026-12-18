import { createFileRoute } from "@tanstack/react-router";
import ApproveAction from "@/pages/ApproveAction";

export const Route = createFileRoute("/approve-action")({
  component: ApproveAction,
});
