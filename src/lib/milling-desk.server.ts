// Server-only reads behind the phone Milling screen. Every read runs as the signed-in caller. Recording is in
// milling-record.server.ts; mobile-money collection, expenses, edits and reports stay on the website.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { MillingCustomersOutput, MillingDeskOutput } from "./api-schemas/milling";
import { kampalaMonth, millingCustomers, millingMonth } from "./millingSummary";
import { requireActiveStaff } from "./staff-home.server";
import { deliverySearchTerm } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Desk = z.infer<typeof MillingDeskOutput>;
type Customers = z.infer<typeof MillingCustomersOutput>;

/** The caller's staff record, refused unless they have Milling or Finance access or are an administrator. */
export async function requireMillingStaff(supabase: Client, userId: string) {
  const employee = await requireActiveStaff(supabase, userId);
  const [milling, finance, admin] = await Promise.all([
    supabase.rpc("user_has_milling_access"),
    supabase.rpc("user_has_permission", { permission_name: "Finance" }),
    supabase.rpc("is_current_user_admin"),
  ]);
  if (milling.error) throw milling.error;
  if (finance.error) throw finance.error;
  if (admin.error) throw admin.error;
  if (milling.data !== true && finance.data !== true && admin.data !== true)
    throw apiError(403, "You do not have access to Milling.");
  return employee;
}

export async function millingDesk(supabase: Client, now: Date = new Date()): Promise<Desk> {
  const { start, next } = kampalaMonth(now);
  const [hulling, payments, expenses, mayExpenses, admin, customers, recent] = await Promise.all([
    supabase
      .from("milling_transactions")
      .select("kgs_hulled, total_amount, amount_paid, balance")
      .gte("date", start)
      .lt("date", next)
      .limit(5000),
    supabase.from("milling_cash_transactions").select("amount_paid").gte("date", start).lt("date", next).limit(5000),
    supabase.from("milling_expenses").select("amount").gte("date", start).lt("date", next).limit(5000),
    supabase.rpc("user_has_permission", { permission_name: "Finance Management" }),
    supabase.rpc("is_current_user_admin"),
    supabase.from("milling_customers").select("status, current_balance").limit(10000),
    supabase
      .from("milling_transactions")
      .select("id, customer_name, date, kgs_hulled, rate_per_kg, total_amount, amount_paid, balance")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  for (const read of [hulling, payments, expenses, mayExpenses, admin, customers, recent]) if (read.error) throw read.error;
  // Expenses are kept from staff outside Finance, so for them a zero would only mean "not shown".
  const seesExpenses = mayExpenses.data === true || admin.data === true;
  const month = millingMonth(hulling.data ?? [], payments.data ?? [], expenses.data ?? []);
  return {
    monthStart: start,
    month: { ...month, expenses: seesExpenses ? month.expenses : null, net: seesExpenses ? month.net : null },
    customers: millingCustomers(customers.data ?? []),
    recent: (recent.data ?? []).map((row) => ({
      id: row.id,
      customer: row.customer_name || "Customer not recorded",
      date: String(row.date).slice(0, 10),
      kilograms: Number(row.kgs_hulled) || 0,
      ratePerKg: Number(row.rate_per_kg) || 0,
      total: Number(row.total_amount) || 0,
      paid: Number(row.amount_paid) || 0,
      balance: Number(row.balance) || 0,
    })),
  };
}

export async function millingCustomerList(supabase: Client, search: string | undefined): Promise<Customers> {
  const term = deliverySearchTerm(search);
  let list = supabase
    .from("milling_customers")
    .select("id, full_name, phone, current_balance, status")
    .order("current_balance", { ascending: false })
    .order("full_name")
    .limit(50);
  if (term) list = list.or(`full_name.ilike.%${term}%,phone.ilike.%${term}%`);
  const { data, error } = await list;
  if (error) throw error;
  return {
    customers: (data ?? []).map((row) => ({
      id: row.id,
      name: row.full_name,
      phone: row.phone || null,
      balance: Number(row.current_balance) || 0,
      active: row.status === "Active",
    })),
  };
}
