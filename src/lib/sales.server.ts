// The phone's Sales & Marketing screens: saved sales, the month's totals and the customers, read and saved
// as the signed-in caller so the sales records' own rules decide. Recording a sale, delivery notes,
// contracts, campaigns and clearance attachment stay on the website.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { AddSalesCustomerInput, AddSalesCustomerOutput, SalesCustomersOutput, SalesDeskOutput } from "./api-schemas/sales";
import { ugandaDay } from "./priceRequest";
import { customerProblem, salesMonths } from "./salesSummary";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
const PAGE = 1000;
const LISTED = 60;

/** Refused unless the caller may open Sales & Marketing (Sales Marketing staff and administrators). */
export async function requireSalesStaff(supabase: Client, userId: string) {
  const employee = await requireActiveStaff(supabase, userId);
  const [allowed, admin] = await Promise.all([supabase.rpc("user_has_permission", { permission_name: "Sales Marketing" }), supabase.rpc("is_current_user_admin")]);
  if (allowed.error) throw allowed.error;
  if (admin.error) throw admin.error;
  if (allowed.data !== true && admin.data !== true) throw apiError(403, "You do not have access to Sales & Marketing.");
  return employee;
}

// Every saved sale, a page at a time, newest first.
async function allSales(supabase: Client) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("sales_transactions")
      .select("id, date, customer, coffee_type, moisture, weight, unit_price, total_amount, truck_details, driver_details, grn_file_url, created_at")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

const words = (value: string | null) => {
  const text = (value ?? "").trim();
  return text ? text : null;
};

export async function salesDesk(supabase: Client, search: string | undefined, now = new Date()): Promise<z.infer<typeof SalesDeskOutput>> {
  const rows = await allSales(supabase);
  const day = ugandaDay(now);
  const term = (search ?? "").trim().toLowerCase();
  const matching = term
    ? rows.filter((row) => [row.customer, row.coffee_type, row.truck_details].some((field) => (field ?? "").toLowerCase().includes(term)))
    : rows;
  return {
    day,
    ...salesMonths(rows, day),
    matching: matching.length,
    sales: matching.slice(0, LISTED).map((row) => ({
      id: row.id,
      date: row.date,
      customer: row.customer,
      coffeeType: row.coffee_type,
      kg: Number(row.weight) || 0,
      unitPrice: Number(row.unit_price) || 0,
      total: Number(row.total_amount) || 0,
      moisture: words(row.moisture),
      truck: words(row.truck_details),
      driver: words(row.driver_details),
      hasGrn: Boolean(row.grn_file_url),
    })),
  };
}

const same = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

export async function salesCustomers(supabase: Client): Promise<z.infer<typeof SalesCustomersOutput>> {
  const [customers, rows] = await Promise.all([supabase.from("customers").select("id, name, country, email, phone, status").order("name"), allSales(supabase)]);
  if (customers.error) throw customers.error;
  return {
    customers: (customers.data ?? []).map((customer) => {
      // Sales carry the customer's name, not a link, so they are matched by name; rows are newest first.
      const theirs = rows.filter((row) => same(row.customer) === same(customer.name));
      return {
        id: customer.id,
        name: customer.name,
        country: customer.country,
        email: words(customer.email),
        phone: words(customer.phone),
        active: customer.status === "Active",
        sales: theirs.length,
        kg: theirs.reduce((sum, row) => sum + (Number(row.weight) || 0), 0),
        lastSale: theirs[0]?.date ?? null,
      };
    }),
  };
}

export async function addSalesCustomer(supabase: Client, input: z.infer<typeof AddSalesCustomerInput>): Promise<z.infer<typeof AddSalesCustomerOutput>> {
  const existing = await supabase.from("customers").select("name");
  if (existing.error) throw existing.error;
  const problem = customerProblem(input, (existing.data ?? []).map((row) => row.name));
  if (problem) return { ok: false, message: problem };
  const phone = (input.phone ?? "").trim();
  // The website form's row, saved as the caller.
  const { error } = await supabase
    .from("customers")
    .insert({ name: input.name.trim(), country: input.country.trim(), email: input.email.trim(), ...(phone ? { phone } : {}), status: "Active" });
  if (error) throw error;
  return { ok: true, message: `${input.name.trim()} was added to the customers.` };
}
