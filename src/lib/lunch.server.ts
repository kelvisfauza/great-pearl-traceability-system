// Lunch Allowances and per diem requests on the phone. Lists are made, rejected and released through the
// website's own routines and release service, called as the signed-in person, so who may do what, the
// separate-Finance rule, the Operations draw and the payouts keep one rule set. The phone pays nothing itself.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type {
  CreateLunchListInput,
  LunchAnswer,
  LunchDeskOutput,
  LunchListOutput,
  LunchStaffOutput,
  PerDiemDeskOutput,
  ReleaseLunchListInput,
} from "./api-schemas/lunch";
import {
  LUNCH_STANDARD,
  lunchActions,
  lunchListProblem,
  lunchPersonState,
  lunchPhone,
  lunchPhoneFee,
  lunchReleaseLine,
  lunchState,
  perDiemState,
} from "./lunchAllowance";
import { requireActiveStaff } from "./staff-home.server";
import { kampalaDay } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Answer = z.infer<typeof LunchAnswer>;
const refused = (message: string): Answer => ({ ok: false, message });
const shillings = (amount: number) =>
  `UGX ${Math.round(amount).toLocaleString("en-US")}`;

/** Refused unless the caller may see lunch lists (Finance approvers and administrators). */
async function requireLunchStaff(supabase: Client, userId: string) {
  const me = await requireActiveStaff(supabase, userId);
  const [finance, admin] = await Promise.all([
    supabase.rpc("can_approve_finance"),
    supabase.rpc("is_current_user_admin"),
  ]);
  if (finance.error) throw finance.error;
  if (admin.error) throw admin.error;
  if (finance.data !== true && admin.data !== true)
    throw apiError(403, "You do not have access to Lunch Allowances.");
  return { ...me, finance: finance.data === true, admin: admin.data === true };
}

async function peopleCounts(supabase: Client, ids: string[]) {
  const counts = new Map<string, number>();
  if (ids.length === 0) return counts;
  const { data, error } = await supabase
    .from("lunch_allowance_items")
    .select("batch_id")
    .in("batch_id", ids)
    .limit(10_000);
  if (error) throw error;
  for (const row of data ?? [])
    counts.set(row.batch_id, (counts.get(row.batch_id) ?? 0) + 1);
  return counts;
}

type Batch = Database["public"]["Tables"]["lunch_allowance_batches"]["Row"];
const summary = (batch: Batch, people: number) => ({
  id: batch.id,
  date: String(batch.allowance_date),
  amount: Number(batch.amount_per_person),
  people,
  total: people * Number(batch.amount_per_person),
  state: lunchState(batch.status),
  waiting:
    batch.status === "pending_admin" || batch.status === "pending_finance",
  by: batch.created_by_name || batch.created_by_email || "",
});

export async function lunchDesk(
  supabase: Client,
  userId: string,
  now: Date = new Date(),
): Promise<z.infer<typeof LunchDeskOutput>> {
  const me = await requireLunchStaff(supabase, userId);
  const { data, error } = await supabase
    .from("lunch_allowance_batches")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  const counts = await peopleCounts(
    supabase,
    (data ?? []).map((batch) => batch.id),
  );
  return {
    today: kampalaDay(now),
    standard: LUNCH_STANDARD,
    canCreate: me.admin,
    lists: (data ?? []).map((batch) =>
      summary(batch, counts.get(batch.id) ?? 0),
    ),
  };
}

async function readList(supabase: Client, id: string) {
  const [batch, items] = await Promise.all([
    supabase
      .from("lunch_allowance_batches")
      .select("*")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("lunch_allowance_items")
      .select("*")
      .eq("batch_id", id)
      .order("employee_name")
      .limit(1000),
  ]);
  if (batch.error) throw batch.error;
  if (items.error) throw items.error;
  return batch.data ? { batch: batch.data, items: items.data ?? [] } : null;
}

export async function lunchList(
  supabase: Client,
  userId: string,
  id: string,
): Promise<z.infer<typeof LunchListOutput>> {
  const me = await requireLunchStaff(supabase, userId);
  const found = await readList(supabase, id);
  if (!found) throw apiError(404, "This lunch list was not found.");
  const { batch, items } = found;
  const actions = lunchActions(
    {
      status: batch.status,
      createdBy: batch.created_by_email,
      approvedBy: batch.admin_approved_by,
      people: items.length,
    },
    me.email,
    me.finance,
  );
  return {
    ...summary(batch, items.length),
    note: batch.notes || null,
    approvedBy: batch.admin_approved_by || null,
    releasedBy: batch.finance_released_by || null,
    rejection: batch.rejection_reason || null,
    canRelease: actions.canRelease,
    canReject: actions.canReject,
    actionNote: actions.note,
    phoneFees: items.length * lunchPhoneFee(Number(batch.amount_per_person)),
    persons: items.map((item) => ({
      id: item.id,
      name: item.employee_name,
      phone: item.phone,
      amount: Number(item.amount),
      state: lunchPersonState(item.status),
      sent: item.status === "sent",
      // The provider's own wording is kept off the phone when it is not plain words.
      problem:
        item.error && !item.error.trim().startsWith("{")
          ? item.error.slice(0, 200)
          : null,
    })),
  };
}

/** Active staff an administrator can tick for lunch, with the phone number on their record. */
export async function lunchStaff(
  supabase: Client,
  userId: string,
): Promise<z.infer<typeof LunchStaffOutput>> {
  const me = await requireLunchStaff(supabase, userId);
  if (!me.admin) throw apiError(403, "Only an Admin can make a lunch list.");
  const { data, error } = await supabase
    .from("employees")
    .select("id, name, department, phone")
    .eq("status", "Active")
    .or("disabled.is.null,disabled.eq.false")
    .order("name")
    .limit(1000);
  if (error) throw error;
  return {
    staff: (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      department: row.department || null,
      phone: row.phone ?? "",
    })),
  };
}

export async function createLunchList(
  supabase: Client,
  userId: string,
  entry: z.infer<typeof CreateLunchListInput>,
  now: Date = new Date(),
): Promise<Answer> {
  const me = await requireLunchStaff(supabase, userId);
  if (!me.admin) return refused("Only an Admin can make a lunch list.");
  const ids = [...new Set(entry.people.map((person) => person.employeeId))];
  if (ids.length !== entry.people.length)
    return refused("Somebody is on the list twice. Nothing was saved.");
  const staff = await supabase
    .from("employees")
    .select("id, name, phone, status, disabled")
    .in("id", ids);
  if (staff.error) throw staff.error;
  const byId = new Map((staff.data ?? []).map((row) => [row.id, row]));
  const people = [];
  for (const person of entry.people) {
    const row = byId.get(person.employeeId);
    if (!row || row.disabled || row.status !== "Active")
      return refused(
        "Somebody on the list is no longer active staff. Open the form again. Nothing was saved.",
      );
    people.push({
      id: row.id,
      name: row.name,
      phone: lunchPhone(person.phone) || lunchPhone(row.phone),
    });
  }
  const problem = lunchListProblem({
    date: entry.date,
    amount: entry.amount,
    people,
  });
  if (problem) return refused(problem);
  if (entry.total !== people.length * entry.amount)
    return refused(
      "The total changed since you checked it. Check the list again. Nothing was saved.",
    );

  // The same list sent twice within two minutes is one list.
  const recent = await supabase
    .from("lunch_allowance_batches")
    .select("id")
    .eq("allowance_date", entry.date)
    .eq("amount_per_person", entry.amount)
    .eq("created_by_email", me.email)
    .eq("status", "pending_finance")
    .gte("created_at", new Date(now.getTime() - 2 * 60 * 1000).toISOString());
  if (recent.error) throw recent.error;
  for (const batch of recent.data ?? []) {
    const items = await supabase
      .from("lunch_allowance_items")
      .select("employee_id")
      .eq("batch_id", batch.id);
    if (items.error) throw items.error;
    const saved = new Set((items.data ?? []).map((item) => item.employee_id));
    if (saved.size === ids.length && ids.every((id) => saved.has(id)))
      return {
        ok: true,
        message:
          "This lunch list was already saved and is waiting for Finance. It was not saved twice.",
      };
  }

  const { error } = await supabase.rpc("create_lunch_allowance_batch", {
    p_date: entry.date,
    p_amount: entry.amount,
    p_notes: entry.note ?? "",
    p_items: people.map((person) => ({
      employee_id: person.id,
      phone: person.phone,
    })),
  });
  if (error) {
    if (error.code === "P0001")
      return refused(`${error.message}. Nothing was saved.`);
    throw error;
  }
  return {
    ok: true,
    message: `Lunch list for ${people.length} ${people.length === 1 ? "person" : "people"} (${shillings(entry.total)}) approved and waiting for Finance.`,
  };
}

export async function rejectLunchList(
  supabase: Client,
  userId: string,
  id: string,
  reason: string,
): Promise<Answer> {
  await requireLunchStaff(supabase, userId);
  const { error } = await supabase.rpc("decide_lunch_allowance_batch", {
    p_batch_id: id,
    p_decision: "reject",
    p_reason: reason,
  });
  if (error) {
    if (error.code === "P0001") return refused(`${error.message}.`);
    throw error;
  }
  return { ok: true, message: "Lunch list rejected. No money was sent." };
}

/** One release through the website's release service, as the caller. An answer that never arrives is unknown, never a failure. */
export async function releaseLunchList(
  supabase: Client,
  userId: string,
  entry: z.infer<typeof ReleaseLunchListInput>,
): Promise<Answer> {
  const me = await requireLunchStaff(supabase, userId);
  const found = await readList(supabase, entry.id);
  if (!found) return refused("This lunch list was not found.");
  const { batch, items } = found;
  const actions = lunchActions(
    {
      status: batch.status,
      createdBy: batch.created_by_email,
      approvedBy: batch.admin_approved_by,
      people: items.length,
    },
    me.email,
    me.finance,
  );
  if (!actions.canRelease)
    return refused(
      actions.note ??
        "This list is not waiting for Finance release. Refresh it.",
    );
  if (entry.total !== items.length * Number(batch.amount_per_person))
    return refused(
      "This list changed since you opened it. Open it again before releasing. No money was sent.",
    );
  try {
    const { data, error } = await supabase.functions.invoke(
      "lunch-allowance-release",
      { body: { batch_id: entry.id, payment_mode: entry.mode } },
    );
    if (error || !data || typeof data !== "object") {
      console.error("Lunch release gave no clear answer:", error?.message);
      return lunchReleaseLine(null);
    }
    const answer = data as {
      ok?: boolean;
      sent?: number;
      failed?: number;
      error?: string;
    };
    return lunchReleaseLine({
      ok: answer.ok === true,
      ...(answer.sent === undefined ? {} : { sent: answer.sent }),
      ...(answer.failed === undefined ? {} : { failed: answer.failed }),
      ...(answer.error === undefined ? {} : { error: answer.error }),
    });
  } catch (failure) {
    console.error("Lunch release failed to answer:", failure);
    return lunchReleaseLine(null);
  }
}

/** The caller's own per diem forms, newest first. */
export async function perDiemDesk(
  supabase: Client,
  userId: string,
): Promise<z.infer<typeof PerDiemDeskOutput>> {
  await requireActiveStaff(supabase, userId);
  const { data, error } = await supabase
    .from("per_diem_requests")
    .select(
      "id, document_number, amount, status, approved_at, rejection_reason, form_data",
    )
    .eq("created_by", userId)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return {
    requests: (data ?? []).map((row) => {
      const form = (
        row.form_data &&
        typeof row.form_data === "object" &&
        !Array.isArray(row.form_data)
          ? row.form_data
          : {}
      ) as Record<string, unknown>;
      return {
        id: row.id,
        number: row.document_number,
        destination:
          typeof form["destination"] === "string" ? form["destination"] : "",
        amount: Number(row.amount) || 0,
        state: perDiemState(row.status, row.approved_at),
        draft: row.status === "draft",
        waiting: row.status === "pending",
        rejection:
          row.status === "rejected" ? row.rejection_reason || null : null,
      };
    }),
  };
}

/** Hands in a printed per diem form by its number, through the website's own routine as the caller. */
export async function submitPerDiem(
  supabase: Client,
  userId: string,
  number: string,
): Promise<Answer> {
  await requireActiveStaff(supabase, userId);
  const { data, error } = await supabase.rpc("submit_per_diem_form", {
    p_number: number.trim().toUpperCase(),
  });
  if (error) {
    if (error.code === "P0001")
      return refused(`${error.message}. Nothing was sent.`);
    throw error;
  }
  const saved = (Array.isArray(data) ? data[0] : data) as {
    document_number?: string;
    amount?: number;
  } | null;
  return {
    ok: true,
    message: `Per diem form ${saved?.document_number ?? number} (${shillings(Number(saved?.amount) || 0)}) was sent and is waiting for Admin approval.`,
  };
}
