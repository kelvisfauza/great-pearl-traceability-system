// The phone's Sales & Marketing screens: saved sales, the month's totals and the customers, read and saved
// as the signed-in caller so the sales records' own rules decide. Delivery notes, the GRN file, contracts,
// campaigns and clearance attachment stay on the website.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { AddSalesCustomerInput, AddSalesCustomerOutput, RecordSaleInput, RecordSaleOutput, SaleFormOutput, SalesCustomersOutput, SalesDeskOutput } from "./api-schemas/sales";
import { ugandaDay } from "./priceRequest";
import { saleProblem, saleTotal } from "./saleEntry";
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

// Stock to sell per coffee type, as the website's sales form counts it: what is left in active and selling batches.
async function stockByType(supabase: Client): Promise<Map<string, number>> {
  const stock = new Map<string, number>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("inventory_batches")
      .select("coffee_type, remaining_kilograms")
      .gt("remaining_kilograms", 0)
      .in("status", ["active", "selling"])
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const row of data ?? []) {
      const type = (row.coffee_type ?? "").trim();
      if (type) stock.set(type, (stock.get(type) ?? 0) + (Number(row.remaining_kilograms) || 0));
    }
    if (!data || data.length < PAGE) return stock;
  }
}

export async function saleForm(supabase: Client, now = new Date()): Promise<z.infer<typeof SaleFormOutput>> {
  const [customers, stock] = await Promise.all([supabase.from("customers").select("id, name").eq("status", "Active").order("name"), stockByType(supabase)]);
  if (customers.error) throw customers.error;
  return {
    today: ugandaDay(now),
    yesterday: ugandaDay(now, -1),
    customers: customers.data ?? [],
    coffee: [...stock].map(([type, availableKg]) => ({ type, availableKg })).sort((a, b) => b.availableKg - a.availableKg),
  };
}

/**
 * Saves the website form's sale row as the caller. The database takes the coffee off the store batches in
 * the same step as the insert, so the phone never touches stock itself and a refused sale deducts nothing.
 */
export async function recordSale(supabase: Client, input: z.infer<typeof RecordSaleInput>, now = new Date()): Promise<z.infer<typeof RecordSaleOutput>> {
  // A repeated send of the same filled form answers with the sale already saved, and takes no stock again.
  const already = async () => {
    if (!input.opId) return false;
    const { data, error } = await supabase.from("sales_transactions").select("id").eq("client_op_id", input.opId).limit(1);
    if (error) throw error;
    return (data ?? []).length > 0;
  };
  if (await already()) return { ok: true, message: "This sale was already saved." };
  const [customer, stock] = await Promise.all([
    supabase.from("customers").select("name, status").eq("id", input.customerId).maybeSingle(),
    stockByType(supabase),
  ]);
  if (customer.error) throw customer.error;
  const coffeeType = input.coffeeType.trim();
  const name = customer.data?.name ?? "";
  const same = name
    ? await supabase.from("sales_transactions").select("id").eq("date", input.date).eq("customer", name).eq("coffee_type", coffeeType).eq("weight", input.kg).limit(1)
    : null;
  if (same?.error) throw same.error;
  const problem = saleProblem(
    { date: input.date, coffeeType, kg: input.kg, unitPrice: input.unitPrice, moisture: input.moisture, truck: input.truck, driver: input.driver },
    {
      today: ugandaDay(now),
      yesterday: ugandaDay(now, -1),
      customerActive: customer.data?.status === "Active",
      availableKg: stock.get(coffeeType) ?? null,
      duplicate: (same?.data ?? []).length > 0,
    },
  );
  if (problem) return { ok: false, message: problem };
  const total = saleTotal(input.kg, input.unitPrice);
  if (total !== input.total) return { ok: false, message: "The total changed while you were entering the sale. Check the figures and save again." };

  const { error } = await supabase.from("sales_transactions").insert({
    date: input.date,
    customer: name,
    coffee_type: coffeeType,
    moisture: input.moisture === undefined ? "" : String(input.moisture),
    weight: input.kg,
    unit_price: input.unitPrice,
    total_amount: total,
    truck_details: input.truck.trim(),
    driver_details: input.driver.trim(),
    status: "Completed",
    ...(input.opId ? { client_op_id: input.opId } : {}),
  });
  if (error) {
    // The same form arrived twice at once: the first one saved it.
    if (error.code === "23505" && (await already())) return { ok: true, message: "This sale was already saved." };
    throw error;
  }

  // The website's notice to the Trade channel; a notice that fails never undoes a saved sale.
  const notice = await supabase.functions.invoke("teams-notify", {
    body: {
      channel: "trade",
      title: `New Sale / Dispatch — ${name}`,
      message: `Customer: ${name}\nCoffee: ${coffeeType}\nWeight: ${input.kg} kg\nUnit Price: UGX ${input.unitPrice.toLocaleString("en-US")}\nTotal: UGX ${total.toLocaleString("en-US")}\nTruck: ${input.truck.trim()}\nDriver: ${input.driver.trim()}\nDate: ${input.date}`,
    },
  });
  if (notice.error) console.error("Sale notice not sent:", notice.error.message);
  return { ok: true, message: `Sale to ${name} saved. ${input.kg.toLocaleString("en-US")} kg of ${coffeeType} was taken off store stock.` };
}
