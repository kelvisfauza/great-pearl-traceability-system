// Rules the website's IT Department and the phone's IT screens share: who counts as online, what an
// administrator may change on an account, and the wording of the texts those changes send.
import { MODULE_ACTIONS, PERMISSION_MODULES, type PermissionModule } from "@/types/granularPermissions";

/** A person is online when their presence was refreshed within two minutes and they did not sign out. */
export const ONLINE_WINDOW_MS = 120_000;
export function isOnline(lastSeen: string | null | undefined, status: string | null | undefined, now: number = Date.now()): boolean {
  if (!lastSeen || status === "offline") return false;
  const seen = new Date(lastSeen).getTime();
  return Number.isFinite(seen) && now - seen < ONLINE_WINDOW_MS;
}

/** Every permission the phone may switch: a department on its own, or one action inside it. */
export const PERMISSION_GROUPS: { module: PermissionModule; actions: string[] }[] = Object.values(PERMISSION_MODULES).map((module) => ({ module, actions: [...MODULE_ACTIONS[module]] }));
const SWITCHABLE = new Set(PERMISSION_GROUPS.flatMap((group) => [group.module, ...group.actions.map((action) => `${group.module}:${action}`)]));
export const isSwitchablePermission = (permission: string) => SWITCHABLE.has(permission);

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().join("\n") === [...b].sort().join("\n");

export interface PermissionChange {
  add: readonly string[];
  remove: readonly string[];
  /** The permissions the administrator was looking at when they chose the change. */
  seen: readonly string[];
}

/** Why a permission change cannot be saved, or null. Permissions the phone does not list are never touched. */
export function permissionChangeProblem(change: PermissionChange, account: { permissions: readonly string[]; isSelf: boolean; role: string }): string | null {
  if (account.isSelf) return "You cannot change your own access. Ask another administrator.";
  if (account.role === "Super Admin" || account.permissions.includes("*")) return "This account has full access. Change it on the website.";
  if (change.add.length + change.remove.length === 0) return "Nothing was changed.";
  if ([...change.add, ...change.remove].some((permission) => !isSwitchablePermission(permission))) return "One of these permissions cannot be changed from the phone.";
  if (change.add.some((permission) => change.remove.includes(permission))) return "A permission cannot be added and removed at once.";
  if (!same(change.seen, account.permissions)) return "This person's access changed since you opened it. Check it again.";
  return null;
}

/** The saved list after the change: everything already there stays in place, removals leave, additions follow. */
export function applyPermissionChange(current: readonly string[], change: Pick<PermissionChange, "add" | "remove">): string[] {
  const kept = current.filter((permission) => !change.remove.includes(permission));
  return [...kept, ...change.add.filter((permission) => !kept.includes(permission))];
}

export const DISABLE_REASON_MIN = 5;
/** Why an account cannot be disabled or enabled, or null. */
export function accountStatusProblem(entry: { disable: boolean; reason?: string | undefined }, account: { isSelf: boolean; disabled: boolean }): string | null {
  if (account.isSelf) return "You cannot disable or enable your own account.";
  if (entry.disable === account.disabled) return entry.disable ? "This account is already disabled." : "This account is already enabled.";
  if (entry.disable && (entry.reason ?? "").trim().length < DISABLE_REASON_MIN) return "Give the reason for disabling this account.";
  return null;
}

export const suspensionText = (name: string, reason: string) => `Dear ${name}, your account at Great Agro Coffee has been suspended. Reason: ${reason}. Contact management for details.`;
export const enabledText = (name: string) => `Dear ${name}, your account at Great Agro Coffee has been enabled successfully. You can now log in at www.greatagrocoffeesystem.site`;

export const MAINTENANCE_DEFAULT_REASON = "System maintenance in progress";
export const recoveryText = (code: string, pin: string) => `MAINTENANCE MODE ACTIVATED. Recovery Code: ${code}. PIN: ${pin}. Use these at the recovery page to restore the system.`;

/** Why maintenance cannot be switched as asked, or null. */
export function maintenanceProblem(entry: { on: boolean; backAt?: string | undefined }, current: { on: boolean }, now: Date = new Date()): string | null {
  if (entry.on === current.on) return entry.on ? "Maintenance is already on." : "Maintenance is already off.";
  if (entry.on && entry.backAt && new Date(entry.backAt).getTime() <= now.getTime()) return "The time back online must be in the future.";
  return null;
}

/** The first plain line of a saved error description: what happened, without the technical tail. */
export function errorHeadline(description: string | null | undefined): string {
  const line = (description ?? "").split("\n").map((part) => part.trim()).find((part) => part.length > 0) ?? "";
  return line.replace(/^What happened:\s*/i, "").slice(0, 240);
}

/** The last four digits of a phone number, so a failed text can be told apart without showing the number. */
export const phoneEnding = (phone: string | null | undefined) => {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : null;
};
