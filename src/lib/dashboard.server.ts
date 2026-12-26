// The phone Dashboard: purchase figures from saved Store deliveries, read as the signed-in caller.
// View-only. Revenue is left out: the cash records hold no income entries, so any figure would be a made-up zero.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { DashboardOutput } from "./api-schemas/dashboard";
import { dashboardFigures, RECENT_DAYS, ugandaMonthStart, type DeliveryRow } from "./dashboardFigures";
import { ugandaDay } from "./priceRequest";
import { requireActiveStaff } from "./staff-home.server";
import { buyingPriceBoard } from "./trade.server";

type Client = SupabaseClient<Database>;
const PAGE = 1000;

async function allowed(supabase: Client, permission: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("user_has_permission", { permission_name: permission });
  if (error) throw error;
  return data === true;
}

// Every matching delivery, a page at a time, so a busy month is never cut off at the first thousand rows.
async function deliveries(supabase: Client, filter: { enteredFrom: string } | { datedFrom: string; datedTo: string }): Promise<DeliveryRow[]> {
  const rows: DeliveryRow[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from("coffee_records").select("kilograms, bags, batch_number, date, created_at");
    query = "enteredFrom" in filter ? query.gte("created_at", filter.enteredFrom) : query.gte("date", filter.datedFrom).lte("date", filter.datedTo);
    const { data, error } = await query.order("id", { ascending: true }).range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

export async function dashboard(supabase: Client, userId: string, now = new Date(), viewOnly = false): Promise<z.infer<typeof DashboardOutput>> {
  await requireActiveStaff(supabase, userId);
  // A view-only sign-in may read the Dashboard without the Reports permission; it can save nothing.
  const [admin, reports, store, quality, finance] = viewOnly ? [false, true, true, false, false] : await Promise.all([
    supabase.rpc("is_current_user_admin").then(({ data, error }) => {
      if (error) throw error;
      return data === true;
    }),
    allowed(supabase, "Reports"),
    allowed(supabase, "Store Management"),
    allowed(supabase, "Quality Control"),
    allowed(supabase, "Finance"),
  ]);
  // The website lists Dashboard for Reports staff and administrators.
  if (!admin && !reports) throw apiError(403, "You do not have access to the Dashboard.");
  const day = ugandaDay(now);
  // A price read that fails must not take the purchase figures down with it.
  const buyingPrices = await buyingPriceBoard().catch((error: unknown) => {
    console.error("Dashboard buying prices not read:", error);
    return null;
  });
  // Delivery records answer only for these staff; for anyone else an empty answer would read as "nothing bought".
  if (!admin && !store && !quality && !finance) return { day, purchases: null, buyingPrices };
  const [recent, entered] = await Promise.all([
    deliveries(supabase, { datedFrom: ugandaDay(now, 1 - RECENT_DAYS), datedTo: day }),
    deliveries(supabase, { enteredFrom: ugandaMonthStart(now, -1).toISOString() }),
  ]);
  return { day, purchases: dashboardFigures(recent, entered, now), buyingPrices };
}
