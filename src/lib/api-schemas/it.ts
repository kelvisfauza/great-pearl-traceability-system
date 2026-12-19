import { z } from "zod/v4";

const Stamp = z.iso.datetime({ offset: true });
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const MaintenanceState = z.object({
  on: z.boolean(),
  reason: z.string().nullable(),
  backAt: Stamp.nullable(),
  scheduledOn: z.boolean(),
  scheduledReason: z.string().nullable(),
  scheduledBackAt: Stamp.nullable(),
});

export const ItDeskOutput = z.object({
  isAdministrator: z.boolean(),
  canSeeSignIns: z.boolean(),
  onlineNow: z.number(),
  openErrors: z.number(),
  failedTextsThisWeek: z.number(),
  maintenance: MaintenanceState,
});

export const ItPeopleInput = z.object({ day: Day.optional() });
export const ItPeopleOutput = z.object({
  day: Day,
  today: Day,
  people: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      department: z.string().nullable(),
      online: z.boolean(),
      away: z.boolean(),
      lastSeenAt: Stamp.nullable(),
      device: z.string().nullable(),
      place: z.string().nullable(),
    }),
  ),
  /** Null when the caller's account may not read sign-in records; never an empty list standing in for a refusal. */
  signIns: z
    .object({
      total: z.number(),
      people: z.number(),
      stillOpen: z.number(),
      rows: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          signedInAt: Stamp,
          signedOutAt: Stamp.nullable(),
          minutes: z.number().nullable(),
          device: z.string().nullable(),
          place: z.string().nullable(),
        }),
      ),
    })
    .nullable(),
});

export const ItProblemsOutput = z.object({
  openErrors: z.number(),
  errors: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      what: z.string(),
      where: z.string().nullable(),
      severity: z.enum(["low", "medium", "high", "critical"]),
      status: z.enum(["open", "investigating"]),
      person: z.string().nullable(),
      advice: z.string().nullable(),
      at: Stamp,
    }),
  ),
  failedTextsThisWeek: z.number(),
  failedTexts: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullable(),
      phoneEnding: z.string().nullable(),
      kind: z.string().nullable(),
      reason: z.string().nullable(),
      at: Stamp,
    }),
  ),
});

export const ItErrorUpdateInput = z.object({ id: z.uuid(), status: z.enum(["investigating", "resolved"]) });
export const ItActionOutput = z.object({ ok: z.boolean(), message: z.string() });

export const MaintenanceInput = z.object({
  on: z.boolean(),
  reason: z.string().trim().max(300).optional(),
  backAt: Stamp.optional(),
});
export const MaintenanceOutput = z.object({ ok: z.boolean(), message: z.string(), maintenance: MaintenanceState });

const Account = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  department: z.string().nullable(),
  position: z.string().nullable(),
  role: z.string(),
  active: z.boolean(),
  disabled: z.boolean(),
  canSignIn: z.boolean(),
  isSelf: z.boolean(),
});
export const ItAccountsOutput = z.object({ accounts: z.array(Account) });
export const ItAccountInput = z.object({ id: z.uuid() });
export const ItAccountOutput = Account.extend({
  disabledReason: z.string().nullable(),
  disabledAt: Stamp.nullable(),
  permissions: z.array(z.string()),
  /** Whether the phone may change this account's access at all (not one's own, not a full-access account). */
  permissionsLocked: z.string().nullable(),
  groups: z.array(z.object({ module: z.string(), wholeDepartment: z.boolean(), actions: z.array(z.object({ action: z.string(), on: z.boolean() })) })),
  /** Saved permissions the phone does not list; shown, never changed. */
  otherPermissions: z.array(z.string()),
});

export const ItAccountStatusInput = z.object({ id: z.uuid(), disable: z.boolean(), reason: z.string().trim().max(300).optional() });
const Permission = z.string().trim().min(1).max(80);
export const ItAccountPermissionsInput = z.object({
  id: z.uuid(),
  add: z.array(Permission).max(120),
  remove: z.array(Permission).max(120),
  seen: z.array(z.string().max(120)).max(400),
});
