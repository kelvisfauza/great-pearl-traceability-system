import { createFileRoute } from "@tanstack/react-router";
import PriceDisplay from "@/pages/PriceDisplay";

export const Route = createFileRoute("/price-display")({
  component: PriceDisplay,
});
