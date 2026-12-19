import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { StoreDeliveriesInput, StoreDeliveriesOutput } from "@/lib/api-schemas/store";
import { requireActiveStaff } from "@/lib/staff-home.server";
import { deliverySearchTerm, deliveryStage, deliveryTotals } from "@/lib/storeDeliveries";

const PAGE = 30;

// The phone Store screen: saved coffee deliveries, newest first. Reads run as the caller, and the screen is
// refused outright to staff without Store access so they never see a list that only looks empty.
export const Route = createFileRoute("/api/public/store-deliveries")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listStoreDeliveries",
        input: StoreDeliveriesInput,
        output: StoreDeliveriesOutput,
        handler: async ({ supabase, userId, input }) => {
          await requireActiveStaff(supabase, userId);
          const [store, admin] = await Promise.all([
            supabase.rpc("user_has_permission", { permission_name: "Store Management" }),
            supabase.rpc("is_current_user_admin"),
          ]);
          if (store.error) throw store.error;
          if (admin.error) throw admin.error;
          if (store.data !== true && admin.data !== true) throw apiError(403, "You do not have access to Store.");

          const today = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Africa/Kampala",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(new Date());

          let list = supabase
            .from("coffee_records")
            .select("id, date, supplier_name, coffee_type, kilograms, bags, batch_number, status, sample_taken, created_at")
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(PAGE + 1);
          if (input.before) list = list.lt("created_at", input.before);
          const term = deliverySearchTerm(input.search);
          if (term) list = list.or(`supplier_name.ilike.%${term}%,batch_number.ilike.%${term}%`);

          const [rows, todays] = await Promise.all([
            list,
            supabase.from("coffee_records").select("kilograms, bags").eq("date", today).limit(1000),
          ]);
          if (rows.error) throw rows.error;
          if (todays.error) throw todays.error;

          const page = (rows.data ?? []).slice(0, PAGE);
          const last = page[page.length - 1];
          return {
            today: deliveryTotals(todays.data ?? []),
            deliveries: page.map((row) => ({
              id: row.id,
              date: row.date,
              supplier: row.supplier_name || "Supplier not recorded",
              coffeeType: row.coffee_type || "",
              kilograms: Number(row.kilograms) || 0,
              bags: Number(row.bags) || 0,
              batchNumber: row.batch_number || null,
              stage: deliveryStage(row.status),
              sampleTaken: row.sample_taken ?? null,
              recordedAt: new Date(row.created_at).toISOString(),
            })),
            nextBefore: (rows.data ?? []).length > PAGE && last ? new Date(last.created_at).toISOString() : null,
          };
        },
      }),
    ),
  },
});
