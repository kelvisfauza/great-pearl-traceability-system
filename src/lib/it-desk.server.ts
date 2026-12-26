// The phone's IT Department. Every read and save runs as the signed-in caller, so the saved records' own
// rules still decide what comes back; the checks here turn a silent empty answer into a clear refusal.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { ItAccountOutput, ItAccountPermissionsInput, ItAccountStatusInput, ItAccountsOutput, ItActionOutput, ItDeskOutput, ItErrorUpdateInput, ItPeopleOutput, ItProblemsOutput, MaintenanceInput, MaintenanceOutput, MaintenanceState } from "./api-schemas/it";
import {
  accountStatusProblem,
  applyPermissionChange,
  enabledText,
  errorHeadline,
  isOnline,
  isSwitchablePermission,
  MAINTENANCE_DEFAULT_REASON,
  maintenanceProblem,
  PERMISSION_GROUPS,
  permissionChangeProblem,
  phoneEnding,
  recoveryText,
  suspensionText,
} from "./itDesk";
import { requireActiveStaff } from "./staff-home.server";
import { kampalaDay } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Action = z.infer<typeof ItActionOutput>;

const RECOVERY_CONTACT = "fauzakusa@greatpearlcoffee.com";
const iso = (value: string | null | undefined) => (value && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : null);
const text = (value: string | null | undefined) => (value && value.trim() && value !== "unknown" && value !== "Unknown Device" ? value.trim() : null);
const joined = (...parts: (string | null | undefined)[]) => parts.map(text).filter(Boolean).join(" · ") || null;

async function flag(supabase: Client, name: "is_current_user_admin"): Promise<boolean> {
  const { data, error } = await supabase.rpc(name);
  if (error) throw error;
  return data === true;
}
async function allowed(supabase: Client, permission: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("user_has_permission", { permission_name: permission });
  if (error) throw error;
  return data === true;
}

/** The caller's staff record, refused unless they may open the IT Department (IT Management staff and administrators). */
export async function requireItStaff(supabase: Client, userId: string) {
  const employee = await requireActiveStaff(supabase, userId);
  const [it, admin] = await Promise.all([allowed(supabase, "IT Management"), flag(supabase, "is_current_user_admin")]);
  if (!it && !admin) throw apiError(403, "You do not have access to the IT Department.");
  return { ...employee, admin };
}

/** Administrators only: the saved staff records refuse everyone else, so the phone says so instead of listing nobody. */
async function requireAdministrator(supabase: Client, userId: string) {
  const staff = await requireItStaff(supabase, userId);
  if (!staff.admin) throw apiError(403, "User accounts are open to administrators only.");
  return staff;
}

export async function maintenanceState(supabase: Client): Promise<z.infer<typeof MaintenanceState>> {
  const { data, error } = await supabase.rpc("get_maintenance_status").maybeSingle();
  if (error) throw error;
  return {
    on: data?.is_active === true,
    reason: data?.is_active ? text(data.reason) : null,
    backAt: data?.is_active ? iso(data.expected_back_online) : null,
    scheduledOn: data?.scheduled_active === true,
    scheduledReason: data?.scheduled_active ? text(data.scheduled_reason) : null,
    scheduledBackAt: data?.scheduled_active ? iso(data.scheduled_back_online) : null,
  };
}

const weekAgo = (now: Date) => new Date(now.getTime() - 7 * 86_400_000).toISOString();

// Counted with the server's own key, after the caller was let into the IT Department: counting as the caller
// checks every one of several hundred thousand rows against their access and times out, which stopped the
// screen from opening. The same people may see these rows, so the figure is the one they would count themselves.
async function serverDb(): Promise<Client> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
async function openErrorCount(): Promise<number> {
  const { count, error } = await (await serverDb()).from("system_errors").select("id", { count: "exact", head: true }).neq("status", "resolved");
  if (error) throw error;
  return count ?? 0;
}
async function failedTextCount(now: Date): Promise<number> {
  const { count, error } = await (await serverDb()).from("sms_logs").select("id", { count: "exact", head: true }).eq("status", "failed").gte("created_at", weekAgo(now));
  if (error) throw error;
  return count ?? 0;
}

export async function itDesk(supabase: Client, userId: string, now: Date = new Date()): Promise<z.infer<typeof ItDeskOutput>> {
  const staff = await requireItStaff(supabase, userId);
  const [presence, errors, texts, maintenance, hr, itLogs] = await Promise.all([
    supabase.from("user_presence").select("status, last_seen"),
    openErrorCount(),
    failedTextCount(now),
    maintenanceState(supabase),
    allowed(supabase, "Human Resources"),
    allowed(supabase, "IT"),
  ]);
  if (presence.error) throw presence.error;
  return {
    isAdministrator: staff.admin,
    canSeeSignIns: staff.admin || hr || itLogs,
    onlineNow: (presence.data ?? []).filter((row) => isOnline(row.last_seen, row.status, now.getTime())).length,
    openErrors: errors,
    failedTextsThisWeek: texts,
    maintenance,
  };
}

export async function itPeople(supabase: Client, userId: string, day: string | undefined, now: Date = new Date()): Promise<z.infer<typeof ItPeopleOutput>> {
  const staff = await requireItStaff(supabase, userId);
  const today = kampalaDay(now);
  const chosen = day && day <= today ? day : today;
  const [hr, itLogs] = await Promise.all([allowed(supabase, "Human Resources"), allowed(supabase, "IT")]);
  const canSeeSignIns = staff.admin || hr || itLogs;
  const [presence, employees, sessions] = await Promise.all([
    supabase.from("user_presence").select("user_id, status, last_seen, city, country, browser, os, device_type, device_model").order("last_seen", { ascending: false }),
    supabase.from("employees").select("auth_user_id, name, department").eq("status", "Active"),
    canSeeSignIns
      ? supabase
          .from("user_session_logs")
          .select("id, user_id, employee_name, employee_email, city, country, browser, os, device_type, device_model, login_at, logout_at, session_duration_minutes", { count: "exact" })
          .eq("session_date", chosen)
          .order("login_at", { ascending: false })
          .order("id")
          .limit(300)
      : Promise.resolve({ data: null, error: null, count: null }),
  ]);
  if (presence.error) throw presence.error;
  if (employees.error) throw employees.error;
  if (sessions.error) throw sessions.error;
  const names = new Map<string, { name: string; department: string | null }>();
  for (const row of sessions.data ?? []) if (row.employee_name && !names.has(row.user_id)) names.set(row.user_id, { name: row.employee_name, department: null });
  for (const row of employees.data ?? []) if (row.auth_user_id) names.set(row.auth_user_id, { name: row.name, department: text(row.department) });
  const rows = sessions.data;
  return {
    day: chosen,
    today,
    people: (presence.data ?? []).map((row) => {
      const online = isOnline(row.last_seen, row.status, now.getTime());
      return {
        id: row.user_id,
        name: names.get(row.user_id)?.name ?? "Staff member",
        department: names.get(row.user_id)?.department ?? null,
        online,
        away: online && row.status === "away",
        lastSeenAt: iso(row.last_seen),
        device: joined(text(row.device_model) ?? row.device_type, row.browser, row.os),
        place: joined(row.city, row.country),
      };
    }),
    signIns: rows
      ? {
          total: sessions.count ?? rows.length,
          people: new Set(rows.map((row) => row.user_id)).size,
          stillOpen: rows.filter((row) => !row.logout_at).length,
          rows: rows.flatMap((row) => {
            const at = iso(row.login_at);
            return at
              ? [
                  {
                    id: row.id,
                    name: row.employee_name || row.employee_email || "Staff member",
                    signedInAt: at,
                    signedOutAt: iso(row.logout_at),
                    minutes: row.session_duration_minutes ?? null,
                    device: joined(text(row.device_model) ?? row.device_type, row.browser, row.os),
                    place: joined(row.city, row.country),
                  },
                ]
              : [];
          }),
        }
      : null,
  };
}

const SEVERITIES = ["low", "medium", "high", "critical"] as const;
const severity = (value: string | null) => SEVERITIES.find((level) => level === value) ?? "medium";

export async function itProblems(supabase: Client, userId: string, now: Date = new Date()): Promise<z.infer<typeof ItProblemsOutput>> {
  await requireItStaff(supabase, userId);
  const [errors, open, texts, failed] = await Promise.all([
    supabase.from("system_errors").select("id, title, description, component, severity, status, user_email, recommendation, created_at").neq("status", "resolved").order("created_at", { ascending: false }).limit(50),
    openErrorCount(),
    supabase.from("sms_logs").select("id, recipient_name, recipient_phone, message_type, failure_reason, created_at").eq("status", "failed").gte("created_at", weekAgo(now)).order("created_at", { ascending: false }).limit(50),
    failedTextCount(now),
  ]);
  if (errors.error) throw errors.error;
  if (texts.error) throw texts.error;
  return {
    openErrors: open,
    errors: (errors.data ?? []).flatMap((row) => {
      const at = iso(row.created_at);
      return at
        ? [
            {
              id: row.id,
              title: row.title,
              what: errorHeadline(row.description),
              where: text(row.component),
              severity: severity(row.severity),
              status: row.status === "investigating" ? ("investigating" as const) : ("open" as const),
              person: text(row.user_email),
              advice: text(row.recommendation)?.slice(0, 600) ?? null,
              at,
            },
          ]
        : [];
    }),
    failedTextsThisWeek: failed,
    failedTexts: (texts.data ?? []).flatMap((row) => {
      const at = iso(row.created_at);
      return at ? [{ id: row.id, name: text(row.recipient_name), phoneEnding: phoneEnding(row.recipient_phone), kind: text(row.message_type), reason: text(row.failure_reason)?.slice(0, 240) ?? null, at }] : [];
    }),
  };
}

export async function updateItError(supabase: Client, userId: string, entry: z.infer<typeof ItErrorUpdateInput>, now: Date = new Date()): Promise<Action> {
  const staff = await requireItStaff(supabase, userId);
  const stamp = now.toISOString();
  const { data, error } = await supabase
    .from("system_errors")
    .update(entry.status === "resolved" ? { status: "resolved", resolved_by: staff.name, resolved_at: stamp, updated_at: stamp } : { status: "investigating", updated_at: stamp })
    .eq("id", entry.id)
    .neq("status", "resolved")
    .select("id");
  if (error) throw error;
  if ((data ?? []).length === 0) return { ok: false, message: "This error was already resolved or could not be changed." };
  return { ok: true, message: entry.status === "resolved" ? "Marked as resolved." : "Marked as being looked into." };
}

type Sms = { error: { message: string } | null; data: unknown };
async function sendText(supabase: Client, body: Record<string, unknown>): Promise<boolean> {
  const sms: Sms = await supabase.functions.invoke("send-sms", { body }).catch((failure: unknown) => ({ error: { message: String(failure) }, data: null }));
  const answer = sms.data as { ok?: unknown; success?: unknown } | null;
  if (sms.error || answer?.ok === false || answer?.success === false) {
    console.error("IT text not sent:", sms.error?.message ?? "refused");
    return false;
  }
  return true;
}

const digits = (length: number) => Array.from(crypto.getRandomValues(new Uint32Array(length)), (n) => String(n % 10)).join("");

/** The maintenance switch, through the website's own guarded routine: administrators only, decided by the database. */
export async function setMaintenance(supabase: Client, userId: string, entry: z.infer<typeof MaintenanceInput>, now: Date = new Date()): Promise<z.infer<typeof MaintenanceOutput>> {
  const staff = await requireItStaff(supabase, userId);
  if (!staff.admin) throw apiError(403, "Only administrators can switch maintenance.");
  const before = await maintenanceState(supabase);
  const problem = maintenanceProblem(entry, before, now);
  if (problem) return { ok: false, message: problem, maintenance: before };
  const code = entry.on ? digits(10) : null;
  const pin = entry.on ? digits(4) : null;
  const { data, error } = await supabase.rpc("set_maintenance_mode", {
    p_activate: entry.on,
    ...(entry.on ? { p_reason: entry.reason || MAINTENANCE_DEFAULT_REASON, p_activated_by: staff.name, ...(entry.backAt ? { p_expected_back_online: entry.backAt } : {}), ...(code && pin ? { p_recovery_key: code, p_recovery_pin: pin } : {}) } : {}),
  });
  if (error) throw error;
  let message = "Maintenance is off. Any scheduled downtime still applies.";
  if (entry.on && code && pin) {
    let sent = false;
    const contact = await supabase.from("employees").select("phone").ilike("email", RECOVERY_CONTACT).maybeSingle();
    if (!contact.error && contact.data?.phone) {
      sent = await sendText(supabase, { phone: contact.data.phone, messageType: "maintenance_recovery", message: recoveryText(code, pin) });
      const id = (data as { id?: unknown } | null)?.id;
      if (sent && typeof id === "string") {
        const marked = await supabase.rpc("mark_maintenance_recovery_sms", { p_id: id, p_phone: contact.data.phone });
        if (marked.error) console.error("Recovery text not recorded:", marked.error.message);
      }
    }
    message = sent ? "Maintenance is on. The recovery code and PIN were sent by text to the authorized administrator." : "Maintenance is on, but the recovery text was not confirmed. Turn maintenance off from here or the website if the code does not arrive.";
  }
  return { ok: true, message, maintenance: await maintenanceState(supabase) };
}

const ACCOUNT_COLUMNS = "id, name, email, phone, department, position, role, status, disabled, disabled_reason, disabled_at, permissions, auth_user_id";

export async function itAccounts(supabase: Client, userId: string): Promise<z.infer<typeof ItAccountsOutput>> {
  await requireAdministrator(supabase, userId);
  const { data, error } = await supabase.from("employees").select("id, name, email, department, position, role, status, disabled, auth_user_id").order("name");
  if (error) throw error;
  return {
    accounts: (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      department: text(row.department),
      position: text(row.position),
      role: row.role,
      active: row.status === "Active",
      disabled: row.disabled === true,
      canSignIn: Boolean(row.auth_user_id),
      isSelf: row.auth_user_id === userId,
    })),
  };
}

async function accountRow(supabase: Client, id: string) {
  const { data, error } = await supabase.from("employees").select(ACCOUNT_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "Account not found");
  return { ...data, permissions: data.permissions ?? [] };
}

export async function itAccount(supabase: Client, userId: string, id: string): Promise<z.infer<typeof ItAccountOutput>> {
  await requireAdministrator(supabase, userId);
  const row = await accountRow(supabase, id);
  const isSelf = row.auth_user_id === userId;
  const has = new Set(row.permissions);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    department: text(row.department),
    position: text(row.position),
    role: row.role,
    active: row.status === "Active",
    disabled: row.disabled === true,
    canSignIn: Boolean(row.auth_user_id),
    isSelf,
    disabledReason: row.disabled ? text(row.disabled_reason) : null,
    disabledAt: row.disabled ? iso(row.disabled_at) : null,
    permissions: row.permissions,
    permissionsLocked: permissionChangeProblem({ add: ["Reports"], remove: [], seen: row.permissions }, { permissions: row.permissions, isSelf, role: row.role }),
    groups: PERMISSION_GROUPS.map((group) => ({ module: group.module, wholeDepartment: has.has(group.module), actions: group.actions.map((action) => ({ action, on: has.has(`${group.module}:${action}`) })) })),
    otherPermissions: row.permissions.filter((permission) => !isSwitchablePermission(permission)),
  };
}

/** Disables or enables an account as the website's Account Status screen does, with the same text to the person. */
export async function setAccountStatus(supabase: Client, userId: string, entry: z.infer<typeof ItAccountStatusInput>, now: Date = new Date()): Promise<Action> {
  await requireAdministrator(supabase, userId);
  const row = await accountRow(supabase, entry.id);
  const problem = accountStatusProblem(entry, { isSelf: row.auth_user_id === userId, disabled: row.disabled === true });
  if (problem) return { ok: false, message: problem };
  const reason = (entry.reason ?? "").trim();
  const { data, error } = await supabase
    .from("employees")
    .update(entry.disable ? { disabled: true, disabled_reason: reason, disabled_at: now.toISOString() } : { disabled: false, disabled_reason: null, disabled_at: null })
    .eq("id", row.id)
    .eq("disabled", row.disabled === true)
    .select("id");
  if (error) throw error;
  if ((data ?? []).length === 0) return { ok: false, message: "This account could not be changed. Open it again and check its state." };
  const told = row.phone ? await sendText(supabase, { phone: row.phone, message: entry.disable ? suspensionText(row.name, reason) : enabledText(row.name) }) : false;
  const done = `${row.name}'s account is now ${entry.disable ? "disabled" : "enabled"}.`;
  return { ok: true, message: told ? `${done} They were told by text.` : `${done} The text to them was not confirmed.` };
}

/** Switches listed permissions on or off for another person; whatever else is saved on the account stays as it is. */
export async function changeAccountPermissions(supabase: Client, userId: string, entry: z.infer<typeof ItAccountPermissionsInput>, now: Date = new Date()): Promise<Action> {
  await requireAdministrator(supabase, userId);
  const row = await accountRow(supabase, entry.id);
  const add = [...new Set(entry.add)].filter((permission) => !row.permissions.includes(permission));
  const remove = [...new Set(entry.remove)].filter((permission) => row.permissions.includes(permission));
  const problem = permissionChangeProblem({ add, remove, seen: entry.seen }, { permissions: row.permissions, isSelf: row.auth_user_id === userId, role: row.role });
  if (problem) return { ok: false, message: problem };
  const wanted = applyPermissionChange(row.permissions, { add, remove });
  const { data, error } = await supabase.from("employees").update({ permissions: wanted, updated_at: now.toISOString() }).eq("id", row.id).select("permissions");
  if (error) throw error;
  const saved = data?.[0]?.permissions;
  if (!saved) return { ok: false, message: "This account's access could not be changed." };
  // An account whose role is fixed keeps its fixed access whatever is sent; say so rather than report a change.
  if ([...saved].sort().join("\n") !== [...wanted].sort().join("\n")) return { ok: false, message: `${row.name}'s access is fixed for their role and was not changed.` };
  return { ok: true, message: `${row.name}'s access was updated. It applies the next time they open the system.` };
}
