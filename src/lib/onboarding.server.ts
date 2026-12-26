// A new staff member's first sign-in details and their guided lessons, for the phone and the website alike.
// The records are closed to everyone directly: the server reads a person's own row for them, and shows rows for
// review only after checking the reviewer is an administrator.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { MyOnboardingOutput, OnboardingReviewsOutput, OnboardingStepOutput } from "./api-schemas/onboarding";
import { ONBOARDING_SECTIONS, cleanDetails, detailsProblem, employeeChanges } from "./onboarding";
import { ugandaDay } from "./priceRequest";
import { requireActiveStaff } from "./staff-home.server";
import { lessonsFor, trainingDone } from "./trainingLessons";

type Client = SupabaseClient<Database>;
type Loose = SupabaseClient;
type Step = z.infer<typeof OnboardingStepOutput>;
const TABLE = "staff_onboarding";

interface Row {
  employee_id: string;
  auth_user_id: string;
  status: string;
  details: Record<string, unknown> | null;
  submitted_at: string | null;
  reviewed_by: string | null;
  review_note: string | null;
  lessons_done: string[] | null;
  training_completed_at: string | null;
}

export async function onboardingDb(): Promise<Loose> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Loose;
}

async function myRow(db: Loose, userId: string): Promise<Row | null> {
  const { data, error } = await db.from(TABLE).select("*").eq("auth_user_id", userId).maybeSingle();
  if (error) throw error;
  return data as Row | null;
}

async function myAccess(supabase: Client, userId: string) {
  const { data, error } = await supabase.from("employees").select("role, permissions").eq("auth_user_id", userId).maybeSingle();
  if (error) throw error;
  return { permissions: Array.isArray(data?.permissions) ? data.permissions : [], isAdmin: data?.role === "Administrator" || data?.role === "Super Admin" };
}

export async function getMyOnboarding(supabase: Client, userId: string): Promise<z.infer<typeof MyOnboardingOutput>> {
  await requireActiveStaff(supabase, userId);
  const row = await myRow(await onboardingDb(), userId);
  if (!row) return { state: "none", note: null, sections: [], details: {}, lessons: [], trainingDone: true };
  const done = row.lessons_done ?? [];
  const lessons = row.status === "approved" ? lessonsFor(await myAccess(supabase, userId)) : [];
  return {
    state: row.status,
    note: row.status === "sent_back" ? row.review_note : null,
    sections: row.status === "approved" ? [] : ONBOARDING_SECTIONS,
    details: row.status === "approved" ? {} : cleanDetails(row.details ?? {}),
    lessons: lessons.map(({ id, title, steps, screen, page }) => ({ id, title, steps, screen, page, done: done.includes(id) })),
    trainingDone: row.status === "approved" && (Boolean(row.training_completed_at) || trainingDone(lessons, done)),
  };
}

export async function submitMyOnboarding(supabase: Client, userId: string, sent: Record<string, string>, now = new Date()): Promise<Step> {
  const me = await requireActiveStaff(supabase, userId);
  const db = await onboardingDb();
  const row = await myRow(db, userId);
  if (!row) return { ok: false, message: "No details are being asked of your account." };
  if (row.status === "approved") return { ok: false, message: "Your details were already approved. Ask an administrator to change them." };
  if (row.status === "submitted") return { ok: false, message: "Your details are already with an administrator for review." };
  const details = cleanDetails(sent);
  const problem = detailsProblem(details, ugandaDay(now));
  if (problem) return { ok: false, message: problem };
  const saved = await db.from(TABLE).update({ status: "submitted", details, submitted_at: now.toISOString(), review_note: null }).eq("auth_user_id", userId).in("status", ["required", "sent_back"]).select("employee_id");
  if (saved.error) throw saved.error;
  if (!saved.data?.length) return { ok: false, message: "Your details are already with an administrator for review." };

  const { data: admins } = await db.from("employees").select("id, department, disabled, status").in("role", ["Administrator", "Super Admin"]);
  const notices = (admins ?? [])
    .filter((a) => a.disabled !== true && a.status === "Active")
    .map((a) => ({ type: "staff_details", title: "New staff details to review", message: `${me.name || me.email} sent their details. Open Human Resources in the app to review and approve them.`, priority: "medium", target_user_id: a.id, target_department: a.department, is_read: false }));
  if (notices.length) {
    const told = await db.from("notifications").insert(notices);
    if (told.error) console.error("Administrators not told of new staff details:", told.error.message);
  }
  return { ok: true, message: "Thank you. Your details were sent to an administrator. You can use the system once they are approved." };
}

export async function completeMyLesson(supabase: Client, userId: string, lessonId: string, now = new Date()): Promise<Step> {
  await requireActiveStaff(supabase, userId);
  const db = await onboardingDb();
  const row = await myRow(db, userId);
  if (!row || row.status !== "approved") return { ok: false, message: "Lessons open once your details are approved." };
  const lessons = lessonsFor(await myAccess(supabase, userId));
  if (!lessons.some((lesson) => lesson.id === lessonId)) return { ok: false, message: "That lesson is not one of yours." };
  const done = [...new Set([...(row.lessons_done ?? []), lessonId])];
  const finished = trainingDone(lessons, done);
  const { error } = await db.from(TABLE).update({ lessons_done: done, ...(finished && !row.training_completed_at ? { training_completed_at: now.toISOString() } : {}) }).eq("auth_user_id", userId);
  if (error) throw error;
  return { ok: true, message: finished ? "You have finished all your lessons. Well done." : "Lesson marked as done." };
}

export async function requireReviewer(supabase: Client, userId: string) {
  const me = await requireActiveStaff(supabase, userId);
  if (me.role !== "Administrator" && me.role !== "Super Admin") throw apiError(403, "Only an administrator can review new staff details.");
  return me;
}

export async function listOnboardingReviews(supabase: Client, userId: string): Promise<z.infer<typeof OnboardingReviewsOutput>> {
  await requireReviewer(supabase, userId);
  const db = await onboardingDb();
  const { data, error } = await db.from(TABLE).select("*").order("updated_at", { ascending: false }).limit(120);
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const ids = rows.map((row) => row.employee_id);
  const { data: people } = ids.length ? await db.from("employees").select("id, name, email, position, department").in("id", ids) : { data: [] };
  const person = new Map((people ?? []).map((p) => [p.id as string, p as { name: string | null; email: string | null; position: string | null; department: string | null }]));
  const shape = (row: Row) => {
    const who = person.get(row.employee_id);
    const details = cleanDetails(row.details ?? {});
    return {
      employeeId: row.employee_id,
      name: who?.name || "Unnamed",
      email: who?.email || "",
      position: who?.position || null,
      department: who?.department || null,
      status: row.status,
      submittedAt: row.submitted_at ? new Date(row.submitted_at).toISOString() : null,
      reviewedBy: row.reviewed_by,
      note: row.review_note,
      answers: ONBOARDING_SECTIONS.map((section) => ({ title: section.title, rows: section.fields.flatMap((f) => (details[f.key] ? [{ label: f.label, value: details[f.key] ?? "" }] : [])) })).filter((section) => section.rows.length > 0),
    };
  };
  return {
    waiting: rows.filter((row) => row.status === "submitted").map(shape),
    notSent: rows.filter((row) => row.status === "required" || row.status === "sent_back").map(shape),
    decided: rows.filter((row) => row.status === "approved").slice(0, 20).map(shape),
  };
}

export async function decideOnboarding(supabase: Client, userId: string, input: { employeeId: string; approve: boolean; note?: string | undefined }, now = new Date()): Promise<Step> {
  const me = await requireReviewer(supabase, userId);
  const note = input.note?.trim() ?? "";
  if (!input.approve && !note) return { ok: false, message: "Say what needs correcting, so the person knows what to change." };
  const db = await onboardingDb();
  const { data: found } = await db.from(TABLE).select("*").eq("employee_id", input.employeeId).maybeSingle();
  const row = found as Row | null;
  if (!row) return { ok: false, message: "Those details were not found." };
  if (row.auth_user_id === userId) return { ok: false, message: "You cannot review your own details. Another administrator must do it." };
  if (row.status !== "submitted") return { ok: false, message: row.status === "approved" ? "These details were already approved." : "The person has not sent their details yet." };
  const details = cleanDetails(row.details ?? {});
  if (input.approve) {
    const problem = detailsProblem(details, ugandaDay(now));
    if (problem) return { ok: false, message: `These details cannot be approved yet. ${problem} Send them back to be corrected.` };
  }
  // Claimed first, so two administrators cannot both decide.
  const review = { reviewed_by: me.name || me.email, reviewed_by_user_id: userId, reviewed_at: now.toISOString(), review_note: note || null };
  const claimed = await db.from(TABLE).update({ status: input.approve ? "approved" : "sent_back", ...review }).eq("employee_id", input.employeeId).eq("status", "submitted").select("employee_id");
  if (claimed.error) throw claimed.error;
  if (!claimed.data?.length) return { ok: false, message: "Another administrator has just decided these details." };

  const { data: employee } = await db.from("employees").select("name, phone").eq("id", input.employeeId).maybeSingle();
  if (input.approve) {
    const saved = await db.from("employees").update(employeeChanges(details)).eq("id", input.employeeId);
    if (saved.error) {
      console.error("Approved details not written to the staff record:", saved.error.message);
      await db.from(TABLE).update({ status: "submitted", reviewed_by: null, reviewed_by_user_id: null, reviewed_at: null, review_note: null }).eq("employee_id", input.employeeId);
      return { ok: false, message: "The details could not be saved on the staff record, so nothing was approved. Try again." };
    }
  }
  await db.from("audit_logs").insert({ action: input.approve ? "staff_details_approved" : "staff_details_sent_back", table_name: "employees", record_id: input.employeeId, reason: note || "New staff details reviewed", performed_by: me.email, department: "Human Resources", record_data: { fields: Object.keys(details) } });
  const phone = details["phone"] || (employee?.phone as string | null) || null;
  if (phone) {
    const message = input.approve
      ? "Great Agro Coffee: your details were approved. Sign in to start your guided lessons on the system."
      : `Great Agro Coffee: your details need a correction before approval. Sign in to fix them. Note: ${note}`;
    const sent = await db.functions.invoke("send-sms", { body: { phone, message, userName: employee?.name ?? "Staff", messageType: "account_creation" } });
    if (sent.error) console.error("Staff details text not sent:", sent.error.message);
  }
  return { ok: true, message: input.approve ? `${employee?.name ?? "The person"} is approved and can now use the system, starting with their lessons.` : "Sent back for correction. The person was told by text." };
}

/** Adds where a new staff member's first sign-in details stand to the sign-in check, so the app opens on the right screen. */
export async function withOnboarding<T extends { access: string; viewOnly: boolean }>(userId: string, answer: T): Promise<T & { onboarding: string }> {
  if (answer.viewOnly || (answer.access !== "granted" && answer.access !== "code_required")) return { ...answer, onboarding: "none" };
  try {
    const row = await myRow(await onboardingDb(), userId);
    return { ...answer, onboarding: row?.status ?? "none" };
  } catch (error) {
    // A failed read never locks existing staff out; a new person is asked again at their next sign-in check.
    console.error("First sign-in details not read:", error);
    return { ...answer, onboarding: "none" };
  }
}
