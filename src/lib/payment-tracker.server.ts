// Server-only read behind the phone Payment Tracker. It runs as the signed-in caller and is view-only: paying a
// balance stays with Finance on the website.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { PaymentTrackerOutput } from "./api-schemas/tracker";
import { partMethods, type PartSource } from "./phoneApprovals";
import { outstandingBalance, paidPercent, sourceLabel, stageLabel, stateLabel, trackerState } from "./paymentTracker";
import { requireActiveStaff } from "./staff-home.server";
import { deliverySearchTerm } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Tracker = z.infer<typeof PaymentTrackerOutput>;

const PAGE = 300;
const iso = (value: string) => new Date(value).toISOString();

/** The caller's staff record, refused unless they may follow payments (administrators, Finance and Procurement). */
export async function requirePaymentTracker(supabase: Client, userId: string) {
  const employee = await requireActiveStaff(supabase, userId);
  const { data, error } = await supabase.rpc("can_track_payments");
  if (error) throw error;
  if (data !== true) throw apiError(403, "You do not have access to the Payment Tracker.");
  return employee;
}

export async function paymentTracker(
  supabase: Client,
  show: "open" | "paid" | "all",
  search: string | undefined,
): Promise<Tracker> {
  const term = deliverySearchTerm(search).toLowerCase();
  let list = supabase
    .from("partial_payments")
    .select(
      "id, payee_name, payee_phone, title, source_type, status, total_amount, paid_amount, balance, approved_by_name, partial_payment_installments(id, amount, balance_after, method, reference, paid_by_name, created_at)",
    )
    .order("updated_at", { ascending: false })
    .limit(PAGE);
  if (show === "open") list = list.eq("status", "part_paid");
  if (show === "paid") list = list.eq("status", "fully_paid");
  const [rows, totals, finance] = await Promise.all([
    list,
    supabase.from("partial_payments").select("status, balance").in("status", ["part_paid", "fully_paid"]).limit(5000),
    supabase.rpc("can_approve_finance"),
  ]);
  // Only Finance approvers pay a balance; everyone else follows it.
  const canPay = finance.data === true;
  if (rows.error) throw rows.error;
  if (totals.error) throw totals.error;
  const all = totals.data ?? [];
  const shown = (rows.data ?? []).filter(
    (row) => !term || `${row.payee_name ?? ""} ${row.title}`.toLowerCase().includes(term),
  );
  return {
    outstanding: outstandingBalance(all),
    openCount: all.filter((row) => row.status === "part_paid").length,
    paidCount: all.filter((row) => row.status === "fully_paid").length,
    payments: shown.map((row) => {
      const state = trackerState(row.status);
      const total = Number(row.total_amount) || 0;
      const paid = Number(row.paid_amount) || 0;
      const stages = [...(row.partial_payment_installments ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
      return {
        id: row.id,
        payee: row.payee_name || "Payee not recorded",
        title: row.title,
        kind: sourceLabel(row.source_type),
        state: stateLabel(state),
        fullyPaid: state === "fully_paid",
        balanceOwed: state === "part_paid" || state === "other",
        total,
        paid,
        balance: Number(row.balance) || 0,
        paidPercent: paidPercent(total, paid),
        approvedBy: row.approved_by_name || null,
        pay: canPay && state === "part_paid" && Number(row.balance) > 0 ? { ref: `tracked:${row.id}`, methods: partMethods(row.source_type as PartSource), hasPhone: !!row.payee_phone } : null,
        stages: stages.map((stage, index) => ({
          id: stage.id,
          label: stageLabel(index, Number(stage.balance_after) || 0),
          amount: Number(stage.amount) || 0,
          method: stage.method,
          reference: stage.reference || null,
          paidBy: stage.paid_by_name || null,
          at: iso(stage.created_at),
          balanceAfter: Number(stage.balance_after) || 0,
        })),
      };
    }),
  };
}
