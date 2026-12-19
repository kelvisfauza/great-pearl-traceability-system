// Applying for leave from the phone. It saves the same approval request as the website's Apply for Leave form,
// as the signed-in caller, and tells the HR channel through the existing Teams notice service.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { ApplyLeaveInput, ApplyLeaveOutput, LeaveDeskOutput } from "./api-schemas/leave";
import { LEAVE_TYPES, leaveDays, leaveIsWaiting, leaveProblem, leaveStateLabel } from "./leaveRequest";
import { requireActiveStaff } from "./staff-home.server";
import { kampalaDay } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
const SITE = "https://greatpearlcoffeesystem.site";

async function applicant(supabase: Client, userId: string) {
  await requireActiveStaff(supabase, userId);
  const { data, error } = await supabase.from("employees").select("id, name, email, department, position").eq("auth_user_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(403, "This account cannot use the app.");
  return data;
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

async function ownRequests(supabase: Client, email: string) {
  const { data, error } = await supabase
    .from("approval_requests")
    .select("id, title, status, amount, details, created_at")
    .eq("type", "leave")
    .eq("requestedby", email)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []).map((row) => {
    const details = (row.details && typeof row.details === "object" && !Array.isArray(row.details) ? row.details : {}) as Record<string, unknown>;
    return { row, details };
  });
}

export async function leaveDesk(supabase: Client, userId: string, now: Date = new Date()): Promise<z.infer<typeof LeaveDeskOutput>> {
  const me = await applicant(supabase, userId);
  const requests = await ownRequests(supabase, me.email);
  return {
    today: kampalaDay(now),
    applyingAs: me.name || me.email,
    types: [...LEAVE_TYPES],
    requests: requests.map(({ row, details }) => ({
      id: String(row.id),
      type: text(details["leave_type"]) || row.title,
      start: text(details["start_date"]) || null,
      end: text(details["end_date"]) || null,
      days: Number(row.amount) || 0,
      reason: text(details["reason"]),
      state: leaveStateLabel(row.status),
      waiting: leaveIsWaiting(row.status),
      requestedAt: new Date(row.created_at).toISOString(),
    })),
  };
}

export async function applyLeave(supabase: Client, userId: string, entry: z.infer<typeof ApplyLeaveInput>, now: Date = new Date()): Promise<z.infer<typeof ApplyLeaveOutput>> {
  const me = await applicant(supabase, userId);
  const problem = leaveProblem(entry);
  if (problem) return { ok: false, message: problem };
  const days = leaveDays(entry.start, entry.end) ?? 0;
  const reason = entry.reason ?? "";

  // The same days asked for again while the first request waits is one request, not two.
  const waiting = (await ownRequests(supabase, me.email)).find(
    ({ row, details }) => leaveIsWaiting(row.status) && details["start_date"] === entry.start && details["end_date"] === entry.end,
  );
  if (waiting) return { ok: true, message: "This leave request was already sent and is waiting for approval. It was not sent twice." };

  const details = { leave_type: entry.type, start_date: entry.start, end_date: entry.end, days, reason, source: "phone_app" };
  const { data: saved, error } = await supabase
    .from("approval_requests")
    .insert({
      type: "leave",
      title: `${entry.type} - ${me.name}`,
      description: reason || `${entry.type} request`,
      department: me.department,
      requestedby: me.email,
      requestedby_name: me.name,
      requestedby_position: me.position,
      daterequested: now.toISOString(),
      amount: days,
      priority: "medium",
      status: "Pending Admin",
      details,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "P0001") return { ok: false, message: `${error.message}. Nothing was sent.` };
    throw error;
  }

  // The website's notice to the HR channel, sent as the caller. A failed notice never undoes a saved request.
  try {
    const notice = await supabase.functions.invoke("teams-notify", {
      body: {
        channel: "hr",
        title: `New Leave Request — ${me.name}`,
        message:
          `Type: ${entry.type}\nFrom: ${entry.start}\nTo: ${entry.end}  (${days} day${days !== 1 ? "s" : ""})\n` +
          `Department: ${me.department ?? "-"}\nReason: ${reason || "-"}\nStatus: Pending Admin`,
        actions: [
          { label: "Review & Approve", url: `${SITE}/approvals?id=${saved.id}` },
          { label: "View Employee Profile", url: `${SITE}/employee/${me.id}` },
        ],
        replyToMessageId: "",
      },
    });
    const messageId = (notice.data as { messageId?: unknown } | null)?.messageId;
    if (notice.error) console.error("Leave notice not sent:", notice.error.message);
    else if (typeof messageId === "string" && messageId)
      await supabase.from("approval_requests").update({ details: { ...details, teams_hr_message_id: messageId } }).eq("id", saved.id);
  } catch (failure) {
    console.error("Leave notice not sent:", failure);
  }
  return { ok: true, message: `Your ${entry.type.toLowerCase()} request for ${days} day${days !== 1 ? "s" : ""} was sent for approval.` };
}
