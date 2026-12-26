// Password resets asked for in the phone app. Nobody is signed in when one is asked for, so every step runs
// with the server key and proves the person with a code sent to the phone saved on their staff record. The new
// password is kept sealed (unreadable in the database) and is set only when an administrator approves.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { PasswordResetsOutput, ResetStepOutput } from "./api-schemas/password-reset";
import { CODES_PER_DAY, CODE_GAP_SECONDS, CODE_MINUTES, CODE_TRIES, decideProblem, newPasswordProblem, resetLapsed } from "./passwordReset";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
type Step = z.infer<typeof ResetStepOutput>;
// The table is newer than the generated types.
type Loose = SupabaseClient;
const TABLE = "password_reset_requests";

interface Row {
  id: string;
  employee_id: string;
  auth_user_id: string;
  email: string;
  employee_name: string | null;
  status: string;
  code_hash: string | null;
  code_expires_at: string | null;
  code_attempts: number;
  sealed_password: string | null;
  requested_at: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_reason: string | null;
  created_at: string;
}

async function admin(): Promise<Loose> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Loose;
}

const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const codeHash = async (id: string, code: string) => hex(await crypto.subtle.digest("SHA-256", encoder.encode(`${id}:${code}`)));

async function sealKey(): Promise<CryptoKey> {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("The server key is missing.");
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(`password-reset-seal:${secret}`));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function seal(password: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await sealKey(), encoder.encode(password)));
  return btoa(String.fromCharCode(...iv, ...sealed));
}

async function unseal(value: string): Promise<string> {
  const bytes = Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await sealKey(), bytes.slice(12));
  return new TextDecoder().decode(plain);
}

// The text service sends only the kinds it knows: "verification" for a code, "account_creation" for account notices.
async function text(db: Loose, phone: string | null, message: string, name: string | null, messageType: "verification" | "account_creation"): Promise<void> {
  if (!phone) return;
  const sent = await db.functions.invoke("send-sms", { body: { phone, message, userName: name ?? "Staff", messageType } });
  if (sent.error) console.error("Password reset text not sent:", sent.error.message);
}

async function activeEmployee(db: Loose, email: string) {
  const { data, error } = await db.from("employees").select("id, name, email, phone, auth_user_id, disabled, status, department").ilike("email", email.trim().toLowerCase().replace(/[%_\\]/g, "\\$&")).maybeSingle();
  if (error) {
    console.error("Password reset staff lookup failed:", error.message);
    return null;
  }
  if (!data || data.disabled === true || (data.status && data.status !== "Active") || !data.auth_user_id) return null;
  return data as { id: string; name: string | null; email: string; phone: string | null; auth_user_id: string; department: string | null };
}

// The same words whether or not the email is a staff account, so the screen cannot be used to find accounts.
const CODE_SENT: Step = { ok: true, message: "If that email belongs to an active staff account, a code was sent by text to the phone number saved for it. It works for 10 minutes." };
const WRONG_CODE: Step = { ok: false, message: "That code is wrong or has expired. Check it, or ask for a new code." };

export async function startPasswordReset(email: string, now = new Date()): Promise<Step> {
  const db = await admin();
  const employee = await activeEmployee(db, email);
  if (!employee?.phone) return CODE_SENT;
  const since = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  const { data: recent } = await db.from(TABLE).select("created_at").eq("employee_id", employee.id).gte("created_at", since).order("created_at", { ascending: false }).limit(CODES_PER_DAY);
  const newest = recent?.[0]?.created_at as string | undefined;
  if ((recent?.length ?? 0) >= CODES_PER_DAY || (newest && now.getTime() - new Date(newest).getTime() < CODE_GAP_SECONDS * 1000)) return CODE_SENT;

  const code = String(100_000 + (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % 900_000);
  const id = crypto.randomUUID();
  const { error } = await db.from(TABLE).insert({
    id,
    employee_id: employee.id,
    auth_user_id: employee.auth_user_id,
    email: employee.email,
    employee_name: employee.name,
    status: "code_sent",
    code_hash: await codeHash(id, code),
    code_expires_at: new Date(now.getTime() + CODE_MINUTES * 60_000).toISOString(),
  });
  if (error) {
    console.error("Password reset not started:", error.message);
    return CODE_SENT;
  }
  await text(db, employee.phone, `Great Agro Coffee: your password reset code is ${code}. It works for ${CODE_MINUTES} minutes. If you did not ask for this, ignore this text and tell an administrator.`, employee.name, "verification");
  return CODE_SENT;
}

export async function finishPasswordReset(input: { email: string; code: string; password: string }, now = new Date()): Promise<Step> {
  const problem = newPasswordProblem(input.password, input.password);
  if (problem) return { ok: false, message: problem };
  const db = await admin();
  const employee = await activeEmployee(db, input.email);
  if (!employee) return WRONG_CODE;
  const { data } = await db.from(TABLE).select("*").eq("employee_id", employee.id).eq("status", "code_sent").order("created_at", { ascending: false }).limit(1);
  const row = (data?.[0] ?? null) as Row | null;
  if (!row || !row.code_hash || !row.code_expires_at || new Date(row.code_expires_at) < now || row.code_attempts >= CODE_TRIES) return WRONG_CODE;
  if ((await codeHash(row.id, input.code.trim())) !== row.code_hash) {
    await db.from(TABLE).update({ code_attempts: row.code_attempts + 1 }).eq("id", row.id);
    return WRONG_CODE;
  }

  // A newer request replaces one still waiting, so an administrator only ever sees the latest password chosen.
  await db.from(TABLE).update({ status: "expired", sealed_password: null }).eq("employee_id", employee.id).eq("status", "pending");
  const saved = await db
    .from(TABLE)
    .update({ status: "pending", sealed_password: await seal(input.password), requested_at: now.toISOString(), code_hash: null })
    .eq("id", row.id)
    .eq("status", "code_sent")
    .select("id");
  if (saved.error || !saved.data?.length) {
    if (saved.error) console.error("Password reset not saved:", saved.error.message);
    return { ok: false, message: "Your request could not be saved. Try again." };
  }

  const { data: admins } = await db.from("employees").select("id, department, disabled, status, auth_user_id").in("role", ["Administrator", "Super Admin"]);
  const notices = (admins ?? [])
    .filter((a) => a.disabled !== true && a.status === "Active" && a.auth_user_id !== employee.auth_user_id)
    .map((a) => ({ type: "password_reset", title: "Password reset waiting for approval", message: `${employee.name ?? employee.email} asked to reset their password. Open Password resets in the app to approve or reject it.`, priority: "high", target_user_id: a.id, target_department: a.department, is_read: false }));
  if (notices.length) {
    const told = await db.from("notifications").insert(notices);
    if (told.error) console.error("Administrators not told of the password reset:", told.error.message);
  }
  await db.from("audit_logs").insert({ action: "password_reset_requested", table_name: "employees", record_id: employee.id, reason: "Password reset asked for in the phone app; waiting for an administrator", performed_by: employee.email, department: "Auth", record_data: { request_id: row.id } });
  return { ok: true, message: "Your request was sent to the administrators. Your new password will work once one of them approves it; until then, your old password still works. You will get a text." };
}

async function requireAdmin(supabase: Client, userId: string) {
  const me = await requireActiveStaff(supabase, userId);
  if (me.role !== "Administrator" && me.role !== "Super Admin") throw apiError(403, "Password resets are open to administrators only.");
  return me;
}

export async function listPasswordResets(supabase: Client, userId: string, now = new Date()): Promise<z.infer<typeof PasswordResetsOutput>> {
  await requireAdmin(supabase, userId);
  const db = await admin();
  const { data, error } = await db.from(TABLE).select("*").in("status", ["pending", "approved", "rejected"]).order("requested_at", { ascending: false }).limit(60);
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const ids = [...new Set(rows.map((row) => row.employee_id))];
  const { data: people } = ids.length ? await db.from("employees").select("id, department").in("id", ids) : { data: [] };
  const department = new Map((people ?? []).map((p) => [p.id as string, (p.department as string | null) ?? null]));
  const shape = (row: Row) => ({
    id: row.id,
    name: row.employee_name || row.email,
    email: row.email,
    department: department.get(row.employee_id) ?? null,
    requestedAt: new Date(row.requested_at ?? row.created_at).toISOString(),
    status: row.status,
    decidedBy: row.decided_by,
    decidedAt: row.decided_at ? new Date(row.decided_at).toISOString() : null,
    reason: row.decision_reason,
    canDecide: row.status === "pending" && row.auth_user_id !== userId,
  });
  return {
    waiting: rows.filter((row) => row.status === "pending" && !resetLapsed(row.requested_at, now)).map(shape),
    decided: rows.filter((row) => row.status !== "pending").slice(0, 20).map(shape),
  };
}

export async function decidePasswordReset(supabase: Client, userId: string, input: { id: string; approve: boolean; reason?: string | undefined }, now = new Date()): Promise<Step> {
  const me = await requireAdmin(supabase, userId);
  const reason = input.reason?.trim() ?? "";
  if (!input.approve && !reason) return { ok: false, message: "Give a reason for rejecting, so the person knows what to do." };
  const db = await admin();
  const { data: found } = await db.from(TABLE).select("*").eq("id", input.id).maybeSingle();
  const row = found as Row | null;
  if (!row) return { ok: false, message: "That reset was not found." };
  const problem = decideProblem({ status: row.status, authUserId: row.auth_user_id, requestedAt: row.requested_at }, { userId, isAdmin: true }, now);
  if (problem) return { ok: false, message: problem };
  const employee = await activeEmployee(db, row.email);
  if (input.approve && (!employee || employee.auth_user_id !== row.auth_user_id)) return { ok: false, message: "This account is no longer active, so the reset cannot be approved. Reject it instead." };

  // Claimed first, so two administrators cannot both decide it.
  const decision = { decided_by: me.name || me.email, decided_by_user_id: userId, decided_at: now.toISOString(), decision_reason: reason || null };
  const claimed = await db.from(TABLE).update({ status: input.approve ? "approved" : "rejected", ...decision }).eq("id", row.id).eq("status", "pending").select("sealed_password");
  if (claimed.error) throw claimed.error;
  const sealed = (claimed.data?.[0] as { sealed_password: string | null } | undefined)?.sealed_password;
  if (!claimed.data?.length) return { ok: false, message: "Another administrator has just decided this reset." };

  if (input.approve) {
    let failed = !sealed;
    if (sealed) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const changed = await supabaseAdmin.auth.admin.updateUserById(row.auth_user_id, { password: await unseal(sealed) });
      if (changed.error) {
        console.error("Approved password not set:", changed.error.message);
        failed = true;
      }
    }
    if (failed) {
      // Back to waiting: nothing changed for the person, and the administrator can try again.
      await db.from(TABLE).update({ status: "pending", decided_by: null, decided_by_user_id: null, decided_at: null, decision_reason: null }).eq("id", row.id);
      return { ok: false, message: "The new password could not be set, so nothing changed. Try again; if it fails again, reject it and ask the person to choose a different password." };
    }
  }
  await db.from(TABLE).update({ sealed_password: null }).eq("id", row.id);
  await db.from("audit_logs").insert({ action: input.approve ? "password_reset_approved" : "password_reset_rejected", table_name: "employees", record_id: row.employee_id, reason: reason || "Password reset decided by an administrator", performed_by: me.email, department: "Auth", record_data: { request_id: row.id } });
  await text(
    db,
    employee?.phone ?? null,
    input.approve
      ? "Great Agro Coffee: your password reset was approved. Sign in with your new password now. If you did not ask for this, tell an administrator at once."
      : `Great Agro Coffee: your password reset was not approved. Your old password still works. Reason: ${reason}`,
    row.employee_name,
    "account_creation",
  );
  return { ok: true, message: input.approve ? `${row.employee_name || row.email} can now sign in with the new password. They have been sent a text.` : "The reset was rejected and the person was told by text. Their old password still works." };
}
