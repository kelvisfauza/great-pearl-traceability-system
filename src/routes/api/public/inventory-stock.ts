import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { viewOnlyRequest } from "@/lib/viewOnly";
import { InventoryStockInput, InventoryStockOutput } from "@/lib/api-schemas/inventory";
import { inventoryStock, requireInventoryStaff } from "@/lib/inventory-stock.server";

// The phone Inventory screen: the stock overview and the batches. Reads run as the caller, and staff without
// Inventory access are refused outright rather than shown an empty store.
export const Route = createFileRoute("/api/public/inventory-stock")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getInventoryStock",
        input: InventoryStockInput,
        output: InventoryStockOutput,
        handler: async ({ supabase, userId, input, request }) => {
          await requireInventoryStaff(supabase, userId, viewOnlyRequest(request));
          return inventoryStock(supabase, input.search);
        },
      }),
    ),
  },
});
