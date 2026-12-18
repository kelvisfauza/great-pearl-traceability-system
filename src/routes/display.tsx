import { createFileRoute } from "@tanstack/react-router";
import IdleDocumentary from "@/pages/IdleDocumentary";

export const Route = createFileRoute("/display")({
  component: IdleDocumentary,
});
