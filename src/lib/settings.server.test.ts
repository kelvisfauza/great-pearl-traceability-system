import { describe, expect, it } from "vitest";

import { settingsDesk, updateMyProfile } from "./settings.server";

const ME = "11111111-1111-4111-8111-111111111111";

// A stand-in for the database: calls are recorded and answered from the test, so no real profile is touched.
function fake(options: { administrator?: boolean; saved?: boolean }) {
  const rpcs: { name: string; args: unknown }[] = [];
  const row = { name: "Practice Person", email: "Practice@example.com", employee_id: "GAC-001", department: "Store", position: "Clerk", role: "User", phone: "0772000111", address: "Kasese", emergency_contact: null, disabled: false, status: "Active" };
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq"]) chain[method] = () => chain;
  chain["maybeSingle"] = () => Promise.resolve({ data: row, error: null });
  const rpc = (name: string, args: unknown) => (rpcs.push({ name, args }), Promise.resolve({ data: name === "is_current_user_administrator" ? (options.administrator ?? false) : { success: options.saved ?? true }, error: null }));
  return { client: { from: () => chain, rpc } as never, rpcs };
}

describe("phone Settings", () => {
  it("shows System Settings to administrators only, without the advanced tools", async () => {
    expect((await settingsDesk(fake({}).client, ME, "https://example.test")).systemSettings).toBeNull();
    const desk = await settingsDesk(fake({ administrator: true }).client, ME, "https://example.test");
    const items = (desk.systemSettings ?? []).flatMap((section) => section.items);
    expect(items.find((item) => item.key === "tool:maintenance")?.url).toBe("https://example.test/admin/system-settings?tool=maintenance");
    expect(items.find((item) => item.key === "/admin/treasury")?.url).toBe("https://example.test/admin/treasury");
    expect(items.some((item) => item.key === "tool:cleanup" || item.key === "tool:super-admin")).toBe(false);
    expect(desk.profile).toMatchObject({ name: "Practice Person", phone: "0772000111", emergencyContact: null });
  });
  it("saves only the changed contact details through the own-profile routine", async () => {
    const db = fake({});
    expect((await updateMyProfile(db.client, ME, { phone: "+256772004165" })).ok).toBe(true);
    expect(db.rpcs.filter((call) => call.name === "update_own_employee_profile")).toEqual([{ name: "update_own_employee_profile", args: { _phone: "0772004165" } }]);
  });
  it("saves nothing for a bad phone number and says when the save was refused", async () => {
    const db = fake({});
    expect(await updateMyProfile(db.client, ME, { phone: "12345" })).toMatchObject({ ok: false });
    expect(db.rpcs.some((call) => call.name === "update_own_employee_profile")).toBe(false);
    expect(await updateMyProfile(fake({ saved: false }).client, ME, { address: "Kasese town" })).toMatchObject({ ok: false, message: "Your profile could not be saved. Nothing was changed." });
  });
});
