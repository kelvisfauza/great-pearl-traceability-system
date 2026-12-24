import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { viewOnlyRequest } from "@/lib/viewOnly";
import { InventoryBatchInput, InventoryBatchOutput } from "@/lib/api-schemas/inventory";
import { inventoryBatch, requireInventoryStaff } from "@/lib/inventory-stock.server";

// One stock batch on the phone: the deliveries in it and what sales have taken out. No prices or values.
export const Route = createFileRoute("/api/public/inventory-batch")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getInventoryBatch",
        input: InventoryBatchInput,
        output: InventoryBatchOutput,
        handler: async ({ supabase, userId, input, request }) => {
          await requireInventoryStaff(supabase, userId, viewOnlyRequest(request));
          return inventoryBatch(supabase, input.batchId);
        },
      }),
    ),
  },
});
