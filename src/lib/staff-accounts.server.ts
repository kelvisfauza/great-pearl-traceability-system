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
import { makePassword, staffAccountProblem } from "./staffAccount";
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
  const [applications, departments, linked, reviews, resets] = await Promise.all([
    supabase.from("job_applications").select("id, applicant_name, ref_code, job_applied_for, status, email, phone").order("created_at", { ascending: false }).limit(100),
    supabase.from("employees").select("department").limit(1000),
    db.from("staff_onboarding").select("job_application_id").not("job_application_id", "is", null),
    isAdmin ? db.from("staff_onboarding").select("id", { count: "exact", head: true }).eq("status", "submitted") : Promise.resolve({ count: null }),
    isAdmin ? db.from("password_reset_requests").select("id", { count: "exact", head: true }).eq("status", "pending") : Promise.resolve({ count: null }),
  ]);
  if (applications.error) throw applications.error;
  const made = new Set((linked.data ?? []).map((row) => row.job_application_id as string));
  return {
    canCreateUsers: isAdmin,
    canReview: isAdmin,
    departments: [...new Set((departments.data ?? []).map((row) => (row.department ?? "").trim()).filter(Boolean))].sort(),
    waitingReviews: isAdmin ? (reviews.count ?? 0) : null,
    waitingResets: isAdmin ? (resets.count ?? 0) : null,
    applicants: (applications.data ?? []).map((a) => ({ id: a.id, name: a.applicant_name, refCode: a.ref_code, job: a.job_applied_for, status: a.status, email: a.email || null, phone: a.phone || null, credentialsCreated: made.has(a.id) })),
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

async function create(supabase: Client, creator: { name: string | null; email: string }, entry: NewStaff, applicationId: string | null): Promise<Created> {
  const problem = staffAccountProblem(entry);
  if (problem) return { ok: false, message: problem };
  const email = entry.email.trim().toLowerCase();
  const phone = entry.phone.replace(/[\s-]/g, "");
  const password = entry.password ?? makePassword((max) => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % max);

  // A new account starts with no department access; an administrator grants it under User accounts.
  const made = await supabase.functions.invoke("create-user", { body: { employeeData: { name: entry.name.trim(), email, password, phone, position: entry.position.trim(), department: entry.department.trim(), role: "User", salary: 0, permissions: [] } } });
  if (made.error) return { ok: false, message: await failureWords(made.error) };
  const answer = made.data as { success?: boolean; error?: string; employee?: { id?: string }; user?: { id?: string } } | null;
  if (!answer?.success || !answer.employee?.id || !answer.user?.id) return { ok: false, message: answer?.error || "The account could not be created. Try again." };

  const db = await onboardingDb();
  const asked = await db.from("staff_onboarding").insert({ employee_id: answer.employee.id, auth_user_id: answer.user.id, status: "required", job_application_id: applicationId, created_by: creator.email });
  if (asked.error) console.error("First sign-in details not set up:", asked.error.message);

  const mail = await db.functions.invoke("send-transactional-email", {
    body: {
      templateName: "general-notification",
      recipientEmail: email,
      idempotencyKey: `staff-credentials-${answer.user.id}`,
      skipSms: true,
      templateData: {
        title: "Your Great Agro Coffee sign-in details",
        recipientName: entry.name.trim(),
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
    },
  });
  const mailed = !mail.error && (mail.data as { email_status?: string } | null)?.email_status !== "failed";
  if (!mailed) console.error("Sign-in details email not sent:", mail.error?.message ?? "email_failed");

  let texted = false;
  if (phone && mailed) {
    const sent = await db.functions.invoke("send-sms", { body: { phone, message: `Great Agro Coffee: your account is ready. Your sign-in details were sent to ${email}. Please check your email, and the spam folder too.`, userName: entry.name.trim(), messageType: "account_creation" } });
    texted = !sent.error && (sent.data as { ok?: boolean; success?: boolean } | null)?.ok !== false;
    if (!texted) console.error("Check-your-email text not sent:", sent.error?.message ?? "refused");
  }
  if (!mailed) return { ok: true, message: `The account for ${entry.name.trim()} was created, but the email with the sign-in details could not be sent. Reset their password from User accounts on the website and give it to them yourself.` };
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
  const digits = (application.phone ?? "").replace(/\D/g, "");
  const phone = digits.startsWith("256") && digits.length === 12 ? `0${digits.slice(3)}` : digits.length === 9 ? `0${digits}` : digits;
  return create(supabase, me, { name: application.applicant_name, email: application.email, phone: /^0\d{9}$/.test(phone) ? phone : "", position: application.job_applied_for, department: input.department }, application.id);
}
