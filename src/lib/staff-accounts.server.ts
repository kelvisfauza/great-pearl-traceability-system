// Human Resources on the phone and the website's "Create credentials": a new staff sign-in is made through the
// website's own create-user service as the caller (so its rule on who may create accounts decides), the person
// is asked for their details at first sign-in, and the sign-in details go to their email with a text asking them
// to check it. The password is never put in a text or shown again.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import type { CreateStaffOutput, HrDeskOutput } from "./api-schemas/onboarding";
import { apiError } from "./api-route";
import { onboardingDb } from "./onboarding.server";
import { trustedInvoke, trustedText } from "./edge-internal.server";
import { applicantHasAccount, makePassword, staffAccountProblem } from "./staffAccount";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
type Created = z.infer<typeof CreateStaffOutput>;
const SITE = "https://greatpearlcoffeesystem.site";

async function hrAccess(supabase: Client, userId: string) {
  const me = await requireActiveStaff(supabase, userId);
  const isAdmin = me.role === "Administrator" || me.role === "Super Admin";
  const { data: hr, error } = await supabase.rpc("user_has_permission", { permission_name: "Human Resources" });
  if (error) throw error;
  if (!isAdmin && hr !== true) throw apiError(403, "You do not have access to Human Resources.");
  return { me, isAdmin };
}

export async function hrDesk(supabase: Client, userId: string): Promise<z.infer<typeof HrDeskOutput>> {
  const { isAdmin } = await hrAccess(supabase, userId);
  const db = await onboardingDb();
  const [applications, staff, linked, reviews, resets] = await Promise.all([
    supabase.from("job_applications").select("id, applicant_name, ref_code, job_applied_for, status, email, phone").order("created_at", { ascending: false }).limit(100),
    db.from("employees").select("department, email, phone").limit(2000),
    db.from("staff_onboarding").select("job_application_id, status").not("job_application_id", "is", null),
    isAdmin ? db.from("staff_onboarding").select("id", { count: "exact", head: true }).eq("status", "submitted") : Promise.resolve({ count: null }),
    isAdmin ? db.from("password_reset_requests").select("id", { count: "exact", head: true }).eq("status", "pending") : Promise.resolve({ count: null }),
  ]);
  if (applications.error) throw applications.error;
  if (staff.error) throw staff.error;
  const people = (staff.data ?? []) as { department: string | null; email: string | null; phone: string | null }[];
  const made = new Map(((linked.data ?? []) as { job_application_id: string; status: string }[]).map((row) => [row.job_application_id, row.status]));
  return {
    canCreateUsers: isAdmin,
    canReview: isAdmin,
    departments: [...new Set(people.map((row) => (row.department ?? "").trim()).filter(Boolean))].sort(),
    waitingReviews: isAdmin ? (reviews.count ?? 0) : null,
    waitingResets: isAdmin ? (resets.count ?? 0) : null,
    applicants: (applications.data ?? []).map((a) => ({
      id: a.id,
      name: a.applicant_name,
      refCode: a.ref_code,
      job: a.job_applied_for,
      status: a.status,
      email: a.email || null,
      phone: a.phone || null,
      credentialsCreated: made.has(a.id),
      // Already a staff member (taken on before, or their email or phone is on a staff record): no second sign-in.
      hasAccount: made.has(a.id) || applicantHasAccount(a, people),
      // The sign-in can be sent again only until the person has signed in and given their details.
      canResend: made.get(a.id) === "required",
    })),
  };
}

async function failureWords(error: unknown): Promise<string> {
  const context = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
  const body = context?.json ? ((await context.json().catch(() => null)) as { error?: unknown } | null) : null;
  return typeof body?.error === "string" && body.error ? body.error : "The account could not be created. Try again.";
}

interface NewStaff {
  name: string;
  email: string;
  phone: string;
  position: string;
  department: string;
  password?: string | undefined;
}

/** Emails the sign-in details. True only when the email service says the email itself went out. */
async function mailSignIn(name: string, email: string, password: string, idempotencyKey: string): Promise<boolean> {
  const mail = await trustedInvoke("send-transactional-email", {
    templateName: "general-notification",
    recipientEmail: email,
    idempotencyKey,
    skipSms: true,
    templateData: {
      title: "Your Great Agro Coffee sign-in details",
      recipientName: name,
      message: [
        "Your account on the Great Agro Coffee system is ready.",
        `Sign-in email | ${email}`,
        `Temporary password | ${password}`,
        "Sign in on the website or in the Great Agro Coffee app. You will first be asked for your personal, contact, education, bank and mobile money details. An administrator approves them, and your account then opens with guided lessons.",
        "Change this password after your first sign-in, and do not share it with anyone.",
      ].join("\n"),
      ctaUrl: `${SITE}/auth`,
      ctaLabel: "Open the system",
    },
  });
  const mailed = mail.ok && mail.data?.["ok"] !== false && mail.data?.["email_status"] === "sent";
  if (!mailed) console.error("Sign-in details email not sent:", mail.status, typeof mail.data?.["error"] === "string" ? mail.data["error"] : "email_failed");
  return mailed;
}

const randomPassword = () => makePassword((max) => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % max);

async function create(supabase: Client, creator: { name: string | null; email: string }, entry: NewStaff, applicationId: string | null): Promise<Created> {
  const problem = staffAccountProblem(entry);
  if (problem) return { ok: false, message: problem };
  const email = entry.email.trim().toLowerCase();
  const phone = entry.phone.replace(/[\s-]/g, "");
  const password = entry.password ?? randomPassword();

  // A new account starts with no department access; an administrator grants it under User accounts.
  const made = await supabase.functions.invoke("create-user", { body: { employeeData: { name: entry.name.trim(), email, password, phone, position: entry.position.trim(), department: entry.department.trim(), role: "User", salary: 0, permissions: [] } } });
  if (made.error) return { ok: false, message: await failureWords(made.error) };
  const answer = made.data as { success?: boolean; error?: string; employee?: { id?: string }; user?: { id?: string } } | null;
  if (!answer?.success || !answer.employee?.id || !answer.user?.id) return { ok: false, message: answer?.error || "The account could not be created. Try again." };

  const db = await onboardingDb();
  const asked = await db.from("staff_onboarding").insert({ employee_id: answer.employee.id, auth_user_id: answer.user.id, status: "required", job_application_id: applicationId, created_by: creator.email });
  if (asked.error) console.error("First sign-in details not set up:", asked.error.message);

  const mailed = await mailSignIn(entry.name.trim(), email, password, `staff-credentials-${answer.user.id}`);
  const texted = phone && mailed ? await trustedText(phone, `Great Agro Coffee: your account is ready. Your sign-in details were sent to ${email}. Please check your email, and the spam folder too.`, entry.name.trim(), "account_creation") : false;
  if (!mailed) return { ok: true, message: `The account for ${entry.name.trim()} was created, but the email with the sign-in details could not be sent. Open Human Resources and tap "Send sign-in details again" on their application.` };
  return { ok: true, message: `Account created. The sign-in details were emailed to ${email}${texted ? " and a text asked them to check their email" : phone ? ", but the text asking them to check their email could not be sent" : ""}. ${asked.error ? "Ask them to tell you if they are not asked for their details at first sign-in." : "They will be asked for their details at first sign-in."}` };
}

export async function createStaffAccount(supabase: Client, userId: string, entry: NewStaff): Promise<Created> {
  const { me, isAdmin } = await hrAccess(supabase, userId);
  if (!isAdmin) return { ok: false, message: "Only an administrator can create a new user." };
  return create(supabase, me, entry, null);
}

export async function createApplicantCredentials(supabase: Client, userId: string, input: { applicationId: string; department: string }): Promise<Created> {
  const { me } = await hrAccess(supabase, userId);
  const { data: application, error } = await supabase.from("job_applications").select("id, applicant_name, email, phone, job_applied_for, status").eq("id", input.applicationId).maybeSingle();
  if (error) throw error;
  if (!application) return { ok: false, message: "That application was not found." };
  if (application.status === "Rejected") return { ok: false, message: "This application was rejected, so no sign-in can be created for it." };
  if (!application.email) return { ok: false, message: "This applicant gave no email address. Add one to the application first: the sign-in details are sent by email." };
  const db = await onboardingDb();
  const { data: existing } = await db.from("staff_onboarding").select("id").eq("job_application_id", application.id).limit(1);
  if (existing?.length) return { ok: false, message: "Sign-in details were already created for this applicant." };
  const staff = await db.from("employees").select("email, phone").limit(2000);
  if (staff.error) throw staff.error;
  if (applicantHasAccount(application, (staff.data ?? []) as { email: string | null; phone: string | null }[])) return { ok: false, message: "This person already has a staff account, so no new sign-in was created. If they cannot sign in, they can use Forgot your password on the sign-in screen." };
  const digits = (application.phone ?? "").replace(/\D/g, "");
  const phone = digits.startsWith("256") && digits.length === 12 ? `0${digits.slice(3)}` : digits.length === 9 ? `0${digits}` : digits;
  return create(supabase, me, { name: application.applicant_name, email: application.email, phone: /^0\d{9}$/.test(phone) ? phone : "", position: application.job_applied_for, department: input.department }, application.id);
}

/** A fresh temporary password for an applicant whose sign-in was made but who has not signed in yet, emailed again. */
export async function resendApplicantCredentials(supabase: Client, userId: string, input: { applicationId: string }): Promise<Created> {
  const { me } = await hrAccess(supabase, userId);
  const db = await onboardingDb();
  const { data: rows } = await db.from("staff_onboarding").select("employee_id, auth_user_id, status").eq("job_application_id", input.applicationId).limit(1);
  const row = (rows?.[0] ?? null) as { employee_id: string; auth_user_id: string; status: string } | null;
  if (!row) return { ok: false, message: "No sign-in has been created for this applicant yet." };
  if (row.status !== "required") return { ok: false, message: "This person has already signed in, so their sign-in details were not sent again. They can use Forgot your password on the sign-in screen." };
  const { data: employee } = await db.from("employees").select("name, email, phone, disabled, status").eq("id", row.employee_id).maybeSingle();
  const person = employee as { name: string | null; email: string | null; phone: string | null; disabled: boolean | null; status: string | null } | null;
  if (!person?.email || person.disabled === true || person.status !== "Active") return { ok: false, message: "This person's account is not active, so nothing was sent." };

  const password = randomPassword();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const changed = await supabaseAdmin.auth.admin.updateUserById(row.auth_user_id, { password });
  if (changed.error) {
    console.error("New temporary password not set:", changed.error.message);
    return { ok: false, message: "A new temporary password could not be made, so nothing was sent. Try again." };
  }
  await db.from("audit_logs").insert({ action: "staff_sign_in_resent", table_name: "employees", record_id: row.employee_id, reason: "Sign-in details sent again from Human Resources with a new temporary password", performed_by: me.email, department: "Human Resources", record_data: { job_application_id: input.applicationId } });
  const name = person.name ?? "Staff";
  const mailed = await mailSignIn(name, person.email, password, `staff-credentials-${row.auth_user_id}-${Date.now()}`);
  if (!mailed) return { ok: false, message: `The email to ${person.email} could not be sent. Check the address on the staff record, then try again.` };
  const phone = (person.phone ?? "").replace(/[\s-]/g, "");
  const texted = phone ? await trustedText(phone, `Great Agro Coffee: your sign-in details were sent again to ${person.email}. Please check your email, and the spam folder too.`, name, "account_creation") : false;
  return { ok: true, message: `New sign-in details were emailed to ${person.email}${texted ? " and a text asked them to check their email" : ""}. Any earlier temporary password no longer works.` };
}
