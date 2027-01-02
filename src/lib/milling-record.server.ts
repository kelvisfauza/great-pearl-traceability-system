// Recording Milling work from the phone: a hulling record, a payment received and a new customer. Each save
// runs as the signed-in caller and writes the rows the website's Milling forms write, so the saved records'
// own rules decide who may record. Unlike the website, the customer's balance is read fresh and changed only
// if nobody else changed it meanwhile, and a save sent twice is answered as already saved.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { MillingRightsOutput, MillingSavedOutput } from "./api-schemas/milling";
import { customerProblem, hullingCharge, hullingProblem, localPhone, paymentProblem } from "./millingEntry";
import { exactNamePattern, kampalaDay } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Saved = z.infer<typeof MillingSavedOutput>;
type Rights = z.infer<typeof MillingRightsOutput>;

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;
const refused = (message: string): Saved => ({ ok: false, message, balance: null });
/** A save repeated inside this window with the same figures is the same tap sent twice. */
const TWICE_WINDOW_MS = 2 * 60 * 1000;

export async function millingRights(supabase: Client): Promise<Rights> {
  const [milling, operations, admin] = await Promise.all([
    supabase.rpc("user_has_milling_access"),
    supabase.rpc("user_has_permission", { permission_name: "Milling Operations" }),
    supabase.rpc("is_current_user_admin"),
  ]);
  if (milling.error) throw milling.error;
  if (operations.error) throw operations.error;
  if (admin.error) throw admin.error;
  return {
    canRecord: milling.data === true || admin.data === true,
    canRecordPayments: operations.data === true || admin.data === true,
  };
}

async function customer(supabase: Client, customerId: string) {
  const { data, error } = await supabase
    .from("milling_customers")
    .select("id, full_name, current_balance")
    .eq("id", customerId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "That customer was not found.");
  return { id: data.id, name: data.full_name, owed: Number(data.current_balance) || 0 };
}

/**
 * Moves the customer's balance by `change`, only from the balance just read, so two people recording for the
 * same customer at once cannot overwrite each other. Returns the new balance, or null when it kept changing.
 */
async function moveBalance(supabase: Client, customerId: string, change: number, floor: boolean): Promise<number | null> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const now = await customer(supabase, customerId);
    const next = floor ? Math.max(0, now.owed + change) : now.owed + change;
    const { data, error } = await supabase
      .from("milling_customers")
      .update({ current_balance: next })
      .eq("id", customerId)
      .eq("current_balance", now.owed)
      .select("id");
    if (error) throw error;
    if (data?.length) return next;
  }
  return null;
}

const UNSETTLED =
  "The record is saved, but the customer's balance could not be updated. Do not enter it again: tell the office so the balance is corrected.";

export async function recordHulling(
  supabase: Client,
  staff: { name: string | null },
  entry: {
    customerId: string;
    kilograms: number;
    ratePerKg: number;
    amountPaid: number;
    seenTotal: number;
    notes?: string | undefined;
    date?: string | undefined;
    opId?: string | undefined;
  },
  now: Date = new Date(),
): Promise<Saved> {
  const who = await customer(supabase, entry.customerId);
  // A record kept on a phone and sent again after an answer was lost: the first one stands.
  const sentBefore = async () => {
    if (!entry.opId) return false;
    const { data, error } = await supabase.from("milling_transactions").select("id").eq("client_op_id", entry.opId).limit(1);
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  };
  const already: Saved = { ok: true, message: `This hulling record for ${who.name} was already saved.`, balance: who.owed };
  if (await sentBefore()) return already;
  const today = kampalaDay(now);
  if (entry.date && (entry.date > today || Number.isNaN(Date.parse(`${entry.date}T00:00:00Z`))))
    return refused("The hulling day cannot be after today.");
  const problem = hullingProblem(entry, who.owed);
  if (problem) return refused(problem);
  const total = hullingCharge(entry.kilograms, entry.ratePerKg);
  if (total !== entry.seenTotal)
    return refused(`The charge for this hulling is ${money(total)}, not ${money(entry.seenTotal)}. Check the figures and save again.`);
  const unpaid = total - entry.amountPaid;
  const day = entry.date ?? today;

  const twice = await supabase
    .from("milling_transactions")
    .select("id")
    .eq("customer_id", who.id)
    .eq("date", day)
    .eq("kgs_hulled", entry.kilograms)
    .eq("total_amount", total)
    .eq("amount_paid", entry.amountPaid)
    .gte("created_at", new Date(now.getTime() - TWICE_WINDOW_MS).toISOString())
    .limit(1);
  if (twice.error) throw twice.error;
  if (twice.data?.length)
    return { ok: true, message: `This hulling record for ${who.name} was already saved a moment ago.`, balance: who.owed };

  const saved = await supabase.from("milling_transactions").insert({
    customer_id: who.id,
    customer_name: who.name,
    date: day,
    kgs_hulled: entry.kilograms,
    rate_per_kg: entry.ratePerKg,
    total_amount: total,
    amount_paid: entry.amountPaid,
    balance: unpaid,
    notes: entry.notes?.trim() || null,
    transaction_type: "hulling",
    created_by: staff.name || "Unknown",
    ...(entry.opId ? { client_op_id: entry.opId } : {}),
  });
  if (saved.error) {
    if (saved.error.code === "23505" && (await sentBefore())) return already;
    throw saved.error;
  }

  const balance = unpaid === 0 ? who.owed : await moveBalance(supabase, who.id, unpaid, false);
  if (balance === null) return { ok: true, message: UNSETTLED, balance: null };
  return {
    ok: true,
    balance,
    message: `Hulling saved for ${who.name}: ${money(total)} charged, ${money(entry.amountPaid)} paid. ${who.name} now owes ${money(Math.max(0, balance))}.`,
  };
}

export async function recordPayment(
  supabase: Client,
  staff: { name: string | null },
  entry: { customerId: string; amount: number; method: string; notes?: string | undefined },
  now: Date = new Date(),
): Promise<Saved> {
  const who = await customer(supabase, entry.customerId);
  const day = kampalaDay(now);

  const twice = await supabase
    .from("milling_cash_transactions")
    .select("id")
    .eq("customer_id", who.id)
    .eq("date", day)
    .eq("amount_paid", entry.amount)
    .gte("created_at", new Date(now.getTime() - TWICE_WINDOW_MS).toISOString())
    .limit(1);
  if (twice.error) throw twice.error;
  if (twice.data?.length)
    return { ok: true, message: `This payment from ${who.name} was already saved a moment ago.`, balance: who.owed };

  const problem = paymentProblem(entry.amount, who.owed);
  if (problem) return refused(problem);

  const saved = await supabase.from("milling_cash_transactions").insert({
    customer_id: who.id,
    customer_name: who.name,
    amount_paid: entry.amount,
    previous_balance: who.owed,
    new_balance: Math.max(0, who.owed - entry.amount),
    payment_method: entry.method,
    notes: entry.notes?.trim() || null,
    date: day,
    created_by: staff.name || "Unknown",
  });
  if (saved.error) throw saved.error;

  const balance = await moveBalance(supabase, who.id, -entry.amount, true);
  if (balance === null) return { ok: true, message: UNSETTLED, balance: null };
  return { ok: true, balance, message: `Payment of ${money(entry.amount)} saved. ${who.name} now owes ${money(balance)}.` };
}

export async function addCustomer(
  supabase: Client,
  entry: { name: string; phone?: string | undefined; address?: string | undefined; openingBalance?: number | undefined; opId?: string | undefined },
): Promise<Saved> {
  const sentBefore = async () => {
    if (!entry.opId) return false;
    const { data, error } = await supabase.from("milling_customers").select("id").eq("client_op_id", entry.opId).limit(1);
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  };
  const already: Saved = { ok: true, message: `${entry.name.trim()} was already added as a milling customer.`, balance: entry.openingBalance ?? 0 };
  if (await sentBefore()) return already;
  const name = entry.name.trim().replace(/\s+/g, " ");
  const phone = localPhone(entry.phone);
  const opening = entry.openingBalance ?? 0;
  const problem = customerProblem({ name, phone, openingBalance: opening });
  if (problem) return refused(problem);

  // The same name with the same phone number (or both without one) is the same customer entered twice.
  const same = await supabase.from("milling_customers").select("id, phone").ilike("full_name", exactNamePattern(name)).limit(20);
  if (same.error) throw same.error;
  if ((same.data ?? []).some((row) => localPhone(row.phone) === phone))
    return refused(`${name} is already registered${phone ? ` with ${phone}` : ""}. Search the customers to find them.`);

  const saved = await supabase.from("milling_customers").insert({
    full_name: name,
    phone,
    address: entry.address?.trim() || null,
    opening_balance: opening,
    current_balance: opening,
    status: "Active",
    ...(entry.opId ? { client_op_id: entry.opId } : {}),
  });
  if (saved.error) {
    if (saved.error.code === "23505" && (await sentBefore())) return already;
    throw saved.error;
  }
  return { ok: true, balance: opening, message: `${name} added as a milling customer.` };
}
