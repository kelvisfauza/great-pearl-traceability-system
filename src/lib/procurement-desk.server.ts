// Server-only reads behind the phone Procurement screen. Every read runs as the signed-in caller, so the
// database's own rules decide what each person sees (supplier advances, for one, are Finance and admin only).
// The screen is view-only.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { ProcurementDeskOutput, ProcurementSuppliersOutput } from "./api-schemas/procurement";
import { savedDeliveryQuality, type DeliveryQuality } from "./deliveryQuality";
import {
  actionCounts,
  groupActions,
  lastDeliveries,
  procurementActions,
  severityLabel,
} from "./procurementActions";
import { priceChange, procurementWeek, summarizeProcurement, type PurchaseDelivery } from "./procurementAnalytics";
import { canSendReminders } from "./procurement-reminder.server";
import { reportFiledToday } from "./procurement-report.server";
import { requireActiveStaff } from "./staff-home.server";
import { deliverySearchTerm, kampalaDay } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Desk = z.infer<typeof ProcurementDeskOutput>;
type Suppliers = z.infer<typeof ProcurementSuppliersOutput>;

/** The caller's staff record, refused unless they have Procurement access or are an administrator. */
export async function requireProcurementStaff(supabase: Client, userId: string) {
  const employee = await requireActiveStaff(supabase, userId);
  const [procurement, admin] = await Promise.all([
    supabase.rpc("user_has_permission", { permission_name: "Procurement" }),
    supabase.rpc("is_current_user_admin"),
  ]);
  if (procurement.error) throw procurement.error;
  if (admin.error) throw admin.error;
  if (procurement.data !== true && admin.data !== true) throw apiError(403, "You do not have access to Procurement.");
  return employee;
}

const PAGE = 1000;
// Far above today's few thousand deliveries; a guard against an endless read, not a display limit.
const MAX_PAGES = 40;
const GROUP_ITEMS = 25;
const SUPPLIER_PAGE = 50;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "19 Dec 2026" from a saved day or timestamp. */
function plainDay(value: string): string {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return value;
  return `${day} ${MONTHS[month - 1] ?? ""} ${year}`;
}

/** Every saved delivery, newest first: the follow-up list needs each supplier's last delivery, however old. */
async function allDeliveries(supabase: Client) {
  const rows: {
    id: string;
    supplier_id: string | null;
    supplier_name: string;
    date: string;
    kilograms: number;
    bags: number;
    coffee_type: string;
    status: string;
    batch_number: string;
  }[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await supabase
      .from("coffee_records")
      .select("id, supplier_id, supplier_name, date, kilograms, bags, coffee_type, status, batch_number")
      .order("date", { ascending: false })
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

/** The saved assessments for these deliveries, matched as the website's Procurement page matches them. */
async function deliveryAssessments(supabase: Client, records: { id: string; batch_number: string }[]) {
  const found: DeliveryQuality[] = [];
  for (let offset = 0; offset < records.length; offset += 100) {
    const chunk = records.slice(offset, offset + 100);
    const ids = chunk.map((record) => record.id).join(",");
    const batches = [...new Set(chunk.map((record) => record.batch_number))]
      .filter(Boolean)
      .map((batch) => `"${batch.replace(/"/g, '\\"')}"`)
      .join(",");
    const { data, error } = await supabase
      .from("quality_assessments")
      .select(
        "id, store_record_id, batch_number, moisture, final_price, suggested_price, calculator_price, group1_defects, group2_defects, fm, pods, husks, stones, updated_at",
      )
      .or(`store_record_id.in.(${ids})${batches ? `,and(store_record_id.is.null,batch_number.in.(${batches}))` : ""}`)
      .order("id")
      .limit(PAGE);
    if (error) throw error;
    found.push(...((data ?? []) as DeliveryQuality[]));
  }
  return found;
}

/** This week's purchases, the reference prices and the website Action Center's follow-up list. */
export async function procurementDesk(supabase: Client, now: Date = new Date()): Promise<Desk> {
  const today = kampalaDay(now);
  const week = procurementWeek(today);
  const [records, suppliers, bookings, supContracts, buyContracts, advances, prices, filed, reminders] = await Promise.all([
    allDeliveries(supabase),
    supabase
      .from("suppliers")
      .select("id, name, phone, origin, bank_name, account_number, date_registered")
      .order("created_at", { ascending: false })
      .limit(2000),
    supabase
      .from("coffee_bookings")
      .select(
        "id, supplier_name, coffee_type, booked_quantity_kg, delivered_quantity_kg, remaining_quantity_kg, expected_delivery_date, expiry_date, status",
      )
      .limit(1000),
    supabase
      .from("supplier_contracts")
      .select("id, supplier_name, kilograms_expected, status, approval_status, date, advance_given")
      .limit(1000),
    supabase
      .from("buyer_contracts")
      .select("id, contract_ref, buyer_name, total_quantity, allocated_quantity, delivery_period_end, status")
      .limit(1000),
    supabase
      .from("supplier_advances")
      .select("id, supplier_id, amount_ugx, outstanding_ugx, is_closed, issued_at")
      .limit(1000),
    supabase
      .from("market_prices")
      .select("drugar_local, wugar_local, robusta_faq_local, updated_at")
      .eq("price_type", "reference_prices")
      .limit(1),
    reportFiledToday(supabase, today),
    canSendReminders(supabase),
  ]);
  for (const read of [suppliers, bookings, supContracts, buyContracts, advances, prices]) {
    if (read.error) throw read.error;
  }

  const items = procurementActions(
    {
      suppliers: suppliers.data ?? [],
      bookings: bookings.data ?? [],
      supContracts: supContracts.data ?? [],
      buyContracts: buyContracts.data ?? [],
      advances: advances.data ?? [],
      lastDelivery: lastDeliveries(records),
      todayKg: records
        .filter((record) => record.date.slice(0, 10) === today)
        .reduce((sum, record) => sum + (Number(record.kilograms) || 0), 0),
    },
    { now: now.getTime(), formatDay: plainDay },
  );
  const counts = actionCounts(items);

  // The weekly figures need only the last two weeks of deliveries and their saved prices.
  const recent = records.filter((record) => record.date.slice(0, 10) >= week.previousStart);
  const assessments = await deliveryAssessments(supabase, recent);
  const purchases: PurchaseDelivery[] = recent.map((record) => ({
    coffeeType: record.coffee_type,
    deliveryDate: record.date,
    kilograms: Number(record.kilograms) || 0,
    weight: Number(record.bags) || 0,
    pricePerKg: savedDeliveryQuality(record, assessments).pricePerKg,
    recordStatus: record.status,
  }));
  const current = summarizeProcurement(purchases, week.start, week.end);
  const previous = summarizeProcurement(purchases, week.previousStart, week.start);
  const lastDay = new Date(`${week.end}T00:00:00Z`);
  lastDay.setUTCDate(lastDay.getUTCDate() - 1);

  const saved = prices.data?.[0];
  const referencePrices = saved
    ? [
        { grade: "Drugar", pricePerKg: saved.drugar_local },
        { grade: "Wugar", pricePerKg: saved.wugar_local },
        { grade: "Robusta FAQ", pricePerKg: saved.robusta_faq_local },
      ].flatMap((price) => (price.pricePerKg == null ? [] : [{ grade: price.grade, pricePerKg: Number(price.pricePerKg) }]))
    : [];

  return {
    week: {
      start: week.start,
      lastDay: lastDay.toISOString().slice(0, 10),
      deliveries: current.reduce((sum, group) => sum + group.deliveries, 0),
      bags: current.reduce((sum, group) => sum + group.bags, 0),
      kilograms: current.reduce((sum, group) => sum + group.kilograms, 0),
      types: current.map((group) => {
        const before = previous.find((item) => item.coffeeType === group.coffeeType)?.averagePrice ?? null;
        return {
          coffeeType: group.coffeeType,
          deliveries: group.deliveries,
          bags: group.bags,
          kilograms: group.kilograms,
          pricedKg: group.pricedKg,
          averagePrice: group.averagePrice,
          previousAveragePrice: before,
          changePercent: priceChange(group.averagePrice, before),
        };
      }),
    },
    referencePrices,
    referencePricesUpdatedAt: saved?.updated_at ? new Date(saved.updated_at).toISOString() : null,
    suppliers: suppliers.data?.length ?? 0,
    reportFiledToday: filed,
    canSendReminders: reminders,
    followUps: {
      urgent: counts.critical,
      followUp: counts.warning,
      info: counts.info,
      total: items.length,
      groups: groupActions(items).map(([name, list]) => ({
        name,
        count: list.length,
        items: list.slice(0, GROUP_ITEMS).map((item) => ({
          id: item.id,
          title: item.title || "Supplier",
          detail: item.detail,
          urgent: item.severity === "critical",
          label: severityLabel(item.severity),
          phone: item.phone?.trim() || null,
          supplierId: item.supplierId ?? null,
          reminder: item.supplierId ? (item.smsMessage ?? null) : null,
        })),
      })),
    },
  };
}

/** Registered suppliers by name, with the contact details Procurement calls them on. */
export async function procurementSuppliers(supabase: Client, search: string | undefined): Promise<Suppliers> {
  const term = deliverySearchTerm(search);
  let list = supabase.from("suppliers").select("id, name, code, origin, phone, date_registered").order("name").limit(SUPPLIER_PAGE);
  if (term) list = list.or(`name.ilike.%${term}%,code.ilike.%${term}%`);
  const [found, total] = await Promise.all([list, supabase.from("suppliers").select("id", { count: "exact", head: true })]);
  if (found.error) throw found.error;
  if (total.error) throw total.error;
  return {
    total: total.count ?? 0,
    suppliers: (found.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      code: row.code || null,
      origin: row.origin || null,
      phone: row.phone?.trim() || null,
      registered: row.date_registered || null,
    })),
  };
}
