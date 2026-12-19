// Server-only reads behind the phone EUDR screen. Every read runs as the signed-in caller. The screen is
// view-only and carries no sale prices; documenting coffee, recording sales, receipts and dispatch reports
// stay on the website.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { EudrDeskOutput, EudrDocument, EudrDocumentOutput, EudrSale } from "./api-schemas/eudr";
import { eudrStatusLabel, eudrTotals } from "./eudrSummary";
import { requireActiveStaff } from "./staff-home.server";
import { deliverySearchTerm } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Desk = z.infer<typeof EudrDeskOutput>;
type Detail = z.infer<typeof EudrDocumentOutput>;
type Doc = z.infer<typeof EudrDocument>;
type Sale = z.infer<typeof EudrSale>;

/**
 * Who may open EUDR, as on the website: EUDR Documentation or Store Management staff and administrators.
 * Sales are a separate rule there (Store-only staff cannot read them), so the answer says whether to show them.
 */
export async function requireEudrStaff(supabase: Client, userId: string): Promise<{ sales: boolean }> {
  await requireActiveStaff(supabase, userId);
  const [eudr, store, admin, quality, procurement, salesTeam] = await Promise.all([
    supabase.rpc("user_has_permission", { permission_name: "EUDR Documentation" }),
    supabase.rpc("user_has_permission", { permission_name: "Store Management" }),
    supabase.rpc("is_current_user_admin"),
    supabase.rpc("user_has_permission", { permission_name: "Quality Control" }),
    supabase.rpc("user_has_permission", { permission_name: "Procurement" }),
    supabase.rpc("user_has_permission", { permission_name: "Sales Marketing" }),
  ]);
  for (const answer of [eudr, store, admin, quality, procurement, salesTeam]) if (answer.error) throw answer.error;
  if (eudr.data !== true && store.data !== true && admin.data !== true)
    throw apiError(403, "You do not have access to EUDR Documentation.");
  return {
    sales: [admin, eudr, quality, procurement, salesTeam].some((answer) => answer.data === true),
  };
}

const DOCUMENT_COLUMNS =
  "id, batch_number, coffee_type, date, total_kilograms, available_kilograms, total_bulked_coffee, total_receipts, status";
const SALE_COLUMNS = "id, sale_date, sold_to, batch_identifier, coffee_type, kilograms";
const PAGE = 1000;
const LISTED = 50;

interface DocumentRow {
  id: string;
  batch_number: string;
  coffee_type: string;
  date: string;
  total_kilograms: number;
  available_kilograms: number;
  total_bulked_coffee: number | null;
  total_receipts: number;
  status: string;
}

interface SaleRow {
  id: string;
  sale_date: string;
  sold_to: string | null;
  batch_identifier: string | null;
  coffee_type: string | null;
  kilograms: number;
}

const toDocument = (row: DocumentRow): Doc => ({
  id: row.id,
  batchNumber: row.batch_number,
  coffeeType: row.coffee_type,
  date: row.date,
  totalKg: Number(row.total_kilograms) || 0,
  availableKg: Number(row.available_kilograms) || 0,
  bulkedKg: Number(row.total_bulked_coffee) || 0,
  receipts: Number(row.total_receipts) || 0,
  status: eudrStatusLabel(row.status),
});

const toSale = (row: SaleRow): Sale => ({
  id: row.id,
  date: row.sale_date,
  buyer: row.sold_to?.trim() || "Buyer not recorded",
  batch: row.batch_identifier?.trim() || "Batch not recorded",
  coffeeType: row.coffee_type?.trim() || "Coffee type not recorded",
  kilograms: Number(row.kilograms) || 0,
});

/** Every saved document's kilograms, read a page at a time so nothing past the first thousand is left out. */
async function documentKilograms(supabase: Client) {
  const rows: { total_kilograms: number; available_kilograms: number }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("eudr_documents")
      .select("total_kilograms, available_kilograms")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

async function saleKilograms(supabase: Client) {
  const rows: { kilograms: number }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from("eudr_sales").select("kilograms").order("id").range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

/** The website's EUDR figures with the newest documents and sales. */
export async function eudrDesk(supabase: Client, search: string | undefined, access: { sales: boolean }): Promise<Desk> {
  const term = deliverySearchTerm(search);
  let documents = supabase
    .from("eudr_documents")
    .select(DOCUMENT_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(LISTED);
  if (term) documents = documents.or(`batch_number.ilike.%${term}%,coffee_type.ilike.%${term}%`);
  let sales = supabase.from("eudr_sales").select(SALE_COLUMNS).order("sale_date", { ascending: false }).limit(LISTED);
  if (term)
    sales = sales.or(`sold_to.ilike.%${term}%,batch_identifier.ilike.%${term}%,coffee_type.ilike.%${term}%`);

  const [allDocuments, allSales, batches, listed, sold] = await Promise.all([
    documentKilograms(supabase),
    access.sales ? saleKilograms(supabase) : Promise.resolve(null),
    supabase.from("eudr_batches").select("id", { count: "exact", head: true }).gt("available_kilograms", 0),
    documents,
    access.sales ? sales : Promise.resolve({ data: null, error: null }),
  ]);
  if (batches.error) throw batches.error;
  if (listed.error) throw listed.error;
  if (sold.error) throw sold.error;
  return {
    summary: { ...eudrTotals(allDocuments, allSales), batchesWithCoffee: batches.count ?? 0 },
    documents: (listed.data ?? []).map(toDocument),
    sales: sold.data ? sold.data.map(toSale) : null,
  };
}

/** One document with its traceable batches and what was sold from it. */
export async function eudrDocument(supabase: Client, documentId: string, access: { sales: boolean }): Promise<Detail> {
  const [document, batches, sales] = await Promise.all([
    supabase.from("eudr_documents").select(`${DOCUMENT_COLUMNS}, documentation_notes`).eq("id", documentId).maybeSingle(),
    supabase
      .from("eudr_batches")
      .select("id, batch_identifier, kilograms, available_kilograms, status, receipts")
      .eq("document_id", documentId)
      .order("batch_sequence")
      .limit(500),
    access.sales
      ? supabase
          .from("eudr_sales")
          .select(SALE_COLUMNS)
          .eq("document_id", documentId)
          .order("sale_date", { ascending: false })
          .limit(500)
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (document.error) throw document.error;
  if (batches.error) throw batches.error;
  if (sales.error) throw sales.error;
  if (!document.data) throw apiError(404, "That document was not found.");
  return {
    document: toDocument(document.data),
    notes: document.data.documentation_notes?.trim() || null,
    batches: (batches.data ?? []).map((row) => ({
      id: row.id,
      name: row.batch_identifier,
      kilograms: Number(row.kilograms) || 0,
      availableKg: Number(row.available_kilograms) || 0,
      status: eudrStatusLabel(row.status),
      receipts: (row.receipts ?? []).filter((receipt) => receipt.trim() !== ""),
    })),
    sales: sales.data ? sales.data.map(toSale) : null,
  };
}
