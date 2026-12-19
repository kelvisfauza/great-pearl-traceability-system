import { describe, expect, it } from "vitest";

import { changeAccountPermissions, itAccounts, itPeople, setAccountStatus, setMaintenance } from "./it-desk.server";

const now = new Date("2026-12-19T11:00:00Z");
const ME = "11111111-1111-4111-8111-111111111111";
const ALEX = "22222222-2222-4222-8222-222222222222";
const ALEX_ROW = "33333333-3333-4333-8333-333333333333";
const MY_ROW = "44444444-4444-4444-8444-444444444444";

// A stand-in for the database and the text service: saves and calls are recorded and answered from the test,
// so no real account, switch or text is touched.
function fake(options: { admin?: boolean; it?: boolean; hr?: boolean; maintenanceOn?: boolean; roleLocked?: boolean; textFails?: boolean; target?: Record<string, unknown> }) {
  const updates: { table: string; value: Record<string, unknown> }[] = [];
  const rpcs: { name: string; args: Record<string, unknown> }[] = [];
  const texts: Record<string, unknown>[] = [];
  const alex = { id: ALEX_ROW, name: "Alex Practice", email: "alex@example.com", phone: "0772000222", department: "Store", position: "Clerk", role: "User", status: "Active", disabled: false, disabled_reason: null, disabled_at: null, permissions: ["General Access", "Store Management", "Store Management:view"], auth_user_id: ALEX, ...options.target };
  const me = { id: MY_ROW, name: "Practice Admin", email: "admin@example.com", phone: "0772000111", department: "IT", position: "Admin", role: "Administrator", status: "Active", disabled: false, disabled_reason: null, disabled_at: null, permissions: ["*"], auth_user_id: ME };
  const from = (table: string) => {
    const filters: Record<string, unknown> = {};
    let update: Record<string, unknown> | null = null;
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "order", "limit", "neq", "gte"]) chain[method] = () => chain;
    chain["eq"] = (column: string, value: unknown) => ((filters[column] = value), chain);
    chain["ilike"] = () => ((filters["contact"] = true), chain);
    chain["update"] = (value: Record<string, unknown>) => ((update = value), updates.push({ table, value }), chain);
    const answer = () => {
      if (table === "employees") {
        if (update) return { data: [{ id: filters["id"], permissions: options.roleLocked ? alex.permissions : update["permissions"] }], error: null };
        if (filters["auth_user_id"]) return { data: me, error: null };
        if (filters["contact"]) return { data: { phone: "0772004165" }, error: null };
        if (filters["id"]) return { data: filters["id"] === MY_ROW ? me : filters["id"] === ALEX_ROW ? alex : null, error: null };
        return { data: [alex, me], error: null };
      }
      if (table === "user_presence") return { data: [{ user_id: ALEX, status: "online", last_seen: "2026-12-19T10:59:30Z", city: "Kasese", country: "Uganda", browser: "Chrome", os: "Android", device_type: "Mobile", device_model: "unknown" }], error: null };
      if (table === "user_session_logs") return { data: [{ id: "s1", user_id: ALEX, employee_name: "Alex Practice", employee_email: "alex@example.com", city: null, country: null, browser: "Chrome", os: null, device_type: "Mobile", device_model: null, login_at: "2026-12-19T05:00:00Z", logout_at: null, session_duration_minutes: null }], error: null, count: 1 };
      return { data: [], error: null, count: 0 };
    };
    chain["maybeSingle"] = () => Promise.resolve(answer());
    chain["then"] = (resolve: (value: unknown) => unknown) => Promise.resolve(answer()).then(resolve);
    return chain;
  };
  const rpc = (name: string, args: Record<string, unknown> = {}) => {
    rpcs.push({ name, args });
    const permission = args["permission_name"];
    const data =
      name === "is_current_user_admin"
        ? (options.admin ?? false)
        : name === "user_has_permission"
          ? permission === "IT Management"
            ? (options.it ?? false)
            : permission === "Human Resources"
              ? (options.hr ?? false)
              : false
          : name === "set_maintenance_mode"
            ? { ok: true, id: "55555555-5555-4555-8555-555555555555" }
            : name === "get_maintenance_status"
              ? { is_active: rpcs.some((call) => call.name === "set_maintenance_mode") ? !options.maintenanceOn : (options.maintenanceOn ?? false), reason: "Upgrade", expected_back_online: null, scheduled_active: false, scheduled_reason: null, scheduled_back_online: null }
              : { ok: true };
    const result = Promise.resolve({ data, error: null });
    return Object.assign(result, { maybeSingle: () => result });
  };
  const invoke = (_name: string, request: { body: Record<string, unknown> }) => (texts.push(request.body), Promise.resolve(options.textFails ? { data: { success: false }, error: null } : { data: { success: true }, error: null }));
  return { client: { from, rpc, functions: { invoke } } as never, updates, rpcs, texts };
}

describe("phone IT Department access", () => {
  it("refuses staff without IT access, and keeps accounts for administrators", async () => {
    await expect(itPeople(fake({}).client, ME, undefined, now)).rejects.toMatchObject({ status: 403 });
    await expect(itAccounts(fake({ it: true }).client, ME)).rejects.toMatchObject({ status: 403 });
    const list = await itAccounts(fake({ admin: true }).client, ME);
    expect(list.accounts.map((a) => [a.name, a.isSelf])).toEqual([["Alex Practice", false], ["Practice Admin", true]]);
  });
  it("shows who is online, and sign-ins only to staff the records allow", async () => {
    const plain = await itPeople(fake({ it: true }).client, ME, undefined, now);
    expect(plain.people[0]).toMatchObject({ name: "Alex Practice", online: true, place: "Kasese · Uganda", device: "Mobile · Chrome · Android" });
    expect(plain.signIns).toBeNull();
    const admin = await itPeople(fake({ admin: true }).client, ME, "2027-01-01", now);
    expect(admin.day).toBe("2026-12-19");
    expect(admin.signIns).toMatchObject({ total: 1, people: 1, stillOpen: 1 });
  });
});

describe("maintenance switch from the phone", () => {
  it("is for administrators only", async () => {
    const db = fake({ it: true });
    await expect(setMaintenance(db.client, ME, { on: true }, now)).rejects.toMatchObject({ status: 403 });
    expect(db.rpcs.some((call) => call.name === "set_maintenance_mode")).toBe(false);
  });
  it("turns on through the guarded routine and texts the recovery code and PIN", async () => {
    const db = fake({ admin: true });
    const answer = await setMaintenance(db.client, ME, { on: true, reason: "Upgrade" }, now);
    const call = db.rpcs.find((c) => c.name === "set_maintenance_mode")?.args ?? {};
    expect(call).toMatchObject({ p_activate: true, p_reason: "Upgrade", p_activated_by: "Practice Admin" });
    expect(String(call["p_recovery_key"])).toMatch(/^\d{10}$/);
    expect(String(call["p_recovery_pin"])).toMatch(/^\d{4}$/);
    expect(db.texts[0]).toMatchObject({ phone: "0772004165", messageType: "maintenance_recovery" });
    expect(String(db.texts[0]?.["message"])).toContain(String(call["p_recovery_key"]));
    expect(answer).toMatchObject({ ok: true, maintenance: { on: true } });
    expect(answer.message).not.toContain(String(call["p_recovery_key"]));
  });
  it("says so when the recovery text is not confirmed, and refuses a repeat", async () => {
    expect((await setMaintenance(fake({ admin: true, textFails: true }).client, ME, { on: true }, now)).message).toMatch(/not confirmed/);
    const db = fake({ admin: true, maintenanceOn: true });
    expect(await setMaintenance(db.client, ME, { on: true }, now)).toMatchObject({ ok: false });
    expect(db.rpcs.some((call) => call.name === "set_maintenance_mode")).toBe(false);
  });
});

describe("accounts from the phone", () => {
  it("disables with a reason and texts the person", async () => {
    const db = fake({ admin: true });
    const answer = await setAccountStatus(db.client, ME, { id: ALEX_ROW, disable: true, reason: "Left the company" }, now);
    expect(answer.ok).toBe(true);
    expect(db.updates).toEqual([{ table: "employees", value: { disabled: true, disabled_reason: "Left the company", disabled_at: now.toISOString() } }]);
    expect(String(db.texts[0]?.["message"])).toContain("suspended. Reason: Left the company");
  });
  it("saves nothing without a reason or on one's own account", async () => {
    const db = fake({ admin: true });
    expect((await setAccountStatus(db.client, ME, { id: ALEX_ROW, disable: true }, now)).ok).toBe(false);
    expect((await setAccountStatus(db.client, ME, { id: MY_ROW, disable: true, reason: "Testing this" }, now)).ok).toBe(false);
    expect(db.updates).toEqual([]);
    expect(db.texts).toEqual([]);
  });
  it("switches listed permissions and keeps the rest of the saved list", async () => {
    const db = fake({ admin: true });
    const seen = ["General Access", "Store Management", "Store Management:view"];
    const answer = await changeAccountPermissions(db.client, ME, { id: ALEX_ROW, add: ["Inventory:view"], remove: ["Store Management:view"], seen }, now);
    expect(answer.ok).toBe(true);
    expect(db.updates[0]?.value["permissions"]).toEqual(["General Access", "Store Management", "Inventory:view"]);
  });
  it("refuses full access, a stale view and a fixed-role account", async () => {
    const seen = ["General Access", "Store Management", "Store Management:view"];
    const db = fake({ admin: true });
    expect((await changeAccountPermissions(db.client, ME, { id: ALEX_ROW, add: ["*"], remove: [], seen }, now)).ok).toBe(false);
    expect((await changeAccountPermissions(db.client, ME, { id: ALEX_ROW, add: ["Inventory"], remove: [], seen: ["General Access"] }, now)).ok).toBe(false);
    expect((await changeAccountPermissions(db.client, ME, { id: MY_ROW, add: ["Inventory"], remove: [], seen: ["*"] }, now)).ok).toBe(false);
    expect(db.updates).toEqual([]);
    const locked = await changeAccountPermissions(fake({ admin: true, roleLocked: true }).client, ME, { id: ALEX_ROW, add: ["Inventory"], remove: [], seen }, now);
    expect(locked).toMatchObject({ ok: false });
    expect(locked.message).toMatch(/fixed/);
  });
});
