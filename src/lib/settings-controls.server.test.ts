import { describe, expect, it } from "vitest";

import { getSettingsControl, getSettingsRecords, saveSettingsControl } from "./settings-controls.server";

const ME = "11111111-1111-4111-8111-111111111111";
const SAVED_AT = "2026-11-26T07:20:25.978+00:00";
const SEEN = new Date(SAVED_AT).toISOString();

// A stand-in for the database: no real setting is read or changed.
function fake(options: { administrator?: boolean; setting?: Record<string, unknown>; blocked?: boolean; notifyOk?: boolean }) {
  const writes: { table: string; row: Record<string, unknown> }[] = [];
  const rpcs: { name: string; args: unknown }[] = [];
  const invoked: string[] = [];
  let setting = options.setting ?? {};
  let savedAt = SAVED_AT;
  const table = (name: string) => {
    const chain: Record<string, unknown> = {};
    let wrote = false;
    for (const method of ["select", "eq", "order", "limit", "ilike", "gte"]) chain[method] = () => chain;
    chain["upsert"] = (row: Record<string, unknown>) => {
      writes.push({ table: name, row });
      wrote = true;
      if (!options.blocked) {
        setting = row["setting_value"] as Record<string, unknown>;
        savedAt = row["updated_at"] as string;
      }
      return chain;
    };
    chain["maybeSingle"] = () =>
      Promise.resolve({ data: name === "employees" ? { name: "Practice Admin", email: "Admin@Example.test", department: "Administration", role: "Administrator", disabled: false, status: "Active" } : { setting_value: setting, updated_at: savedAt }, error: null });
    chain["then"] = (resolve: (value: unknown) => void) => resolve({ data: wrote ? (options.blocked ? [] : [{ setting_key: "x" }]) : [], error: null });
    return chain;
  };
  const rpc = (name: string, args: unknown) => {
    rpcs.push({ name, args });
    if (name === "is_current_user_administrator") return Promise.resolve({ data: options.administrator ?? true, error: null });
    if (name === "get_loyalty_awards_status") return Promise.resolve({ data: { suspended: true, mode: "off" }, error: null });
    return Promise.resolve({ data: {}, error: null });
  };
  const functions = { invoke: (name: string) => (invoked.push(name), Promise.resolve({ data: { ok: options.notifyOk ?? true }, error: null })) };
  return { client: { from: table, rpc, functions } as never, writes, rpcs, invoked };
}

describe("System Settings controls for the phone", () => {
  it("refuses staff who are not administrators, for reading and for saving", async () => {
    const db = fake({ administrator: false });
    await expect(getSettingsControl(db.client, ME, "automation")).rejects.toMatchObject({ status: 403 });
    await expect(saveSettingsControl(db.client, ME, { id: "automation", seen: SEEN, values: [{ key: "withdrawal_auto", on: false }] })).rejects.toMatchObject({ status: 403 });
    await expect(getSettingsRecords(db.client, ME, "audit")).rejects.toMatchObject({ status: 403 });
    expect(db.writes).toEqual([]);
  });

  it("saves a changed limit into the website's record and keeps the rest of it", async () => {
    const db = fake({ setting: { withdrawal_auto: true, withdrawal_limit: 30000, work_days: 30 } });
    const shown = await getSettingsControl(db.client, ME, "automation");
    expect(shown.seen).toBe(SEEN);
    const out = await saveSettingsControl(db.client, ME, { id: "automation", seen: shown.seen, values: [{ key: "withdrawal_limit", number: 20000 }, { key: "work_days", number: 30 }] });
    expect(out).toMatchObject({ ok: true, message: "Automatic actions saved." });
    expect(db.writes).toHaveLength(1);
    expect(db.writes[0]).toMatchObject({ table: "system_settings", row: { setting_key: "automation_controls", updated_by: ME, setting_value: { withdrawal_auto: true, withdrawal_limit: 20000, work_days: 30, changed_by: "admin@example.test" } } });
    expect(out.control.values.find((value) => value.key === "withdrawal_limit")?.number).toBe(20000);
  });

  it("saves nothing on top of someone else's newer change, an amount outside its limits, or a blocked save", async () => {
    const db = fake({ setting: { withdrawal_limit: 30000 } });
    expect(await saveSettingsControl(db.client, ME, { id: "automation", seen: "2026-01-01T00:00:00.000Z", values: [{ key: "withdrawal_limit", number: 20000 }] })).toMatchObject({ ok: false });
    expect((await saveSettingsControl(db.client, ME, { id: "automation", seen: SEEN, values: [{ key: "withdrawal_limit", number: 900000 }] })).message).toBe("Automatic limit: enter 1,000 to 500,000.");
    expect((await saveSettingsControl(db.client, ME, { id: "automation", seen: SEEN, values: [{ key: "not_a_setting", on: true }] })).ok).toBe(false);
    expect(db.writes).toEqual([]);
    const blocked = fake({ setting: { withdrawal_limit: 30000 }, blocked: true });
    expect(await saveSettingsControl(blocked.client, ME, { id: "automation", seen: SEEN, values: [{ key: "withdrawal_limit", number: 20000 }] })).toMatchObject({ ok: false, message: "This was not saved. Your account may not change these settings." });
  });

  it("turns loyalty on only after the warning is agreed, then tells staff as the website does", async () => {
    const db = fake({});
    const first = await saveSettingsControl(db.client, ME, { id: "loyalty-awards", seen: "never", values: [{ key: "on", on: true }] });
    expect(first).toMatchObject({ ok: false, needsAgreement: true });
    expect(db.rpcs.some((call) => call.name === "set_loyalty_awards_enabled")).toBe(false);
    const second = await saveSettingsControl(db.client, ME, { id: "loyalty-awards", seen: "never", values: [{ key: "on", on: true }], agreed: true });
    expect(second.message).toBe("Loyalty turned on. The confirmations to staff were sent.");
    expect(db.rpcs.find((call) => call.name === "set_loyalty_awards_enabled")?.args).toEqual({ p_enabled: true });
    expect(db.invoked).toEqual(["loyalty-reenabled-notify"]);
  });

  it("has no screen for a control that is not a plain saved choice", async () => {
    await expect(getSettingsControl(fake({}).client, ME, "wallet-ops")).rejects.toMatchObject({ status: 404 });
    await expect(getSettingsRecords(fake({}).client, ME, "backup")).rejects.toMatchObject({ status: 404 });
  });
});
