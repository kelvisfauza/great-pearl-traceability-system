// Server-only reads behind the phone Inventory screen. Every read runs as the signed-in caller. The screen is
// view-only and carries no prices or stock values.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { InventoryBatch, InventoryBatchOutput, InventoryStockOutput } from "./api-schemas/inventory";
import { batchStatusLabel, isSoldOut, stockSummary } from "./inventoryStock";
import { requireActiveStaff } from "./staff-home.server";
import { deliverySearchTerm } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Batch = z.infer<typeof InventoryBatch>;
type Stock = z.infer<typeof InventoryStockOutput>;
type Detail = z.infer<typeof InventoryBatchOutput>;

/** The caller's staff record, refused unless they have Inventory access or are an administrator. */
export async function requireInventoryStaff(supabase: Client, userId: string, viewOnly = false) {
  const employee = await requireActiveStaff(supabase, userId);
  // A view-only sign-in may read this screen without the department permission; it can save nothing.
  if (viewOnly) return employee;
  const [inventory, admin] = await Promise.all([
    supabase.rpc("user_has_permission", { permission_name: "Inventory" }),
    supabase.rpc("is_current_user_admin"),
  ]);
  if (inventory.error) throw inventory.error;
  if (admin.error) throw admin.error;
  if (inventory.data !== true && admin.data !== true) throw apiError(403, "You do not have access to Inventory.");
  return employee;
}

const BATCH_COLUMNS = "id, batch_code, coffee_type, batch_date, total_kilograms, remaining_kilograms, status";
const SOLD_OUT_PAGE = 50;

interface BatchRow {
  id: string;
  batch_code: string;
  coffee_type: string;
  batch_date: string;
  total_kilograms: number;
  remaining_kilograms: number;
  status: string;
}

const toBatch = (row: BatchRow): Batch => ({
  id: row.id,
  batchCode: row.batch_code,
  coffeeType: row.coffee_type,
  date: row.batch_date,
  receivedKg: Number(row.total_kilograms) || 0,
  remainingKg: Number(row.remaining_kilograms) || 0,
  status: batchStatusLabel(row.status),
  soldOut: isSoldOut(row),
});

/** The website's stock overview and its two batch lists, newest first. */
export async function inventoryStock(supabase: Client, search: string | undefined): Promise<Stock> {
  const term = deliverySearchTerm(search).toLowerCase();
  const [all, bySupplier] = await Promise.all([
    supabase
      .from("inventory_batches")
      .select(BATCH_COLUMNS)
      .order("batch_date", { ascending: false })
      .order("batch_code")
      .limit(5000),
    term
      ? supabase.from("inventory_batch_sources").select("batch_id").ilike("supplier_name", `%${term}%`).limit(1000)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (all.error) throw all.error;
  if (bySupplier.error) throw bySupplier.error;
  const rows = all.data ?? [];
  const supplied = new Set((bySupplier.data ?? []).map((row) => row.batch_id));
  const matches = (row: BatchRow) =>
    !term ||
    row.batch_code.toLowerCase().includes(term) ||
    row.coffee_type.toLowerCase().includes(term) ||
    supplied.has(row.id);
  const shown = rows.filter(matches);
  return {
    summary: stockSummary(rows),
    active: shown.filter((row) => !isSoldOut(row)).map(toBatch),
    soldOut: shown
      .filter((row) => isSoldOut(row))
      .slice(0, SOLD_OUT_PAGE)
      .map(toBatch),
  };
}

/** One batch with the deliveries in it and what sales have taken out. */
export async function inventoryBatch(supabase: Client, batchId: string): Promise<Detail> {
  const [batch, sources, sales] = await Promise.all([
    supabase.from("inventory_batches").select(BATCH_COLUMNS).eq("id", batchId).maybeSingle(),
    supabase
      .from("inventory_batch_sources")
      .select("id, supplier_name, kilograms, purchase_date")
      .eq("batch_id", batchId)
      .order("purchase_date")
      .limit(500),
    supabase
      .from("inventory_batch_sales")
      .select("id, customer_name, kilograms_deducted, sale_date")
      .eq("batch_id", batchId)
      .order("sale_date")
      .limit(500),
  ]);
  if (batch.error) throw batch.error;
  if (sources.error) throw sources.error;
  if (sales.error) throw sales.error;
  if (!batch.data) throw apiError(404, "That batch was not found.");
  return {
    batch: toBatch(batch.data),
    deliveries: (sources.data ?? []).map((row) => ({
      id: row.id,
      supplier: row.supplier_name || "Supplier not recorded",
      kilograms: Number(row.kilograms) || 0,
      date: row.purchase_date,
    })),
    sales: (sales.data ?? []).map((row) => ({
      id: row.id,
      customer: row.customer_name || null,
      kilograms: Number(row.kilograms_deducted) || 0,
      date: row.sale_date,
    })),
  };
}
