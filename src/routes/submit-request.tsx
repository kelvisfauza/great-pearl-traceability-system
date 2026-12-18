import { createFileRoute } from "@tanstack/react-router";
import SubmitRequest from "@/pages/SubmitRequest";

export const Route = createFileRoute("/submit-request")({
  component: SubmitRequest,
});
