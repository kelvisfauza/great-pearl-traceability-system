import { describe, expect, it } from "vitest";

import { accountStatusProblem, applyPermissionChange, errorHeadline, isOnline, isSwitchablePermission, maintenanceProblem, permissionChangeProblem, phoneEnding } from "./itDesk";

const now = new Date("2026-12-19T11:00:00Z");

describe("who is online", () => {
  it("counts presence refreshed within two minutes, never a signed-out person", () => {
    expect(isOnline("2026-12-19T10:58:30Z", "online", now.getTime())).toBe(true);
    expect(isOnline("2026-12-19T10:58:00Z", "online", now.getTime())).toBe(false);
    expect(isOnline("2026-12-19T10:59:59Z", "offline", now.getTime())).toBe(false);
    expect(isOnline(null, "online", now.getTime())).toBe(false);
  });
});

describe("permission changes", () => {
  const account = { permissions: ["General Access", "Store Management", "Store Management:view"], isSelf: false, role: "User" };
  const seen = [...account.permissions].reverse();
  it("accepts listed permissions and leaves the rest of the saved list alone", () => {
    const change = { add: ["Inventory:view"], remove: ["Store Management:view"], seen };
    expect(permissionChangeProblem(change, account)).toBeNull();
    expect(applyPermissionChange(account.permissions, change)).toEqual(["General Access", "Store Management", "Inventory:view"]);
  });
  it("refuses a person's own account and full-access accounts", () => {
    expect(permissionChangeProblem({ add: ["Inventory"], remove: [], seen }, { ...account, isSelf: true })).toMatch(/your own/);
    expect(permissionChangeProblem({ add: ["Inventory"], remove: [], seen: ["*"] }, { permissions: ["*"], isSelf: false, role: "Administrator" })).toMatch(/full access/);
    expect(permissionChangeProblem({ add: ["Inventory"], remove: [], seen }, { ...account, role: "Super Admin" })).toMatch(/full access/);
  });
  it("refuses permissions the phone does not list, including full access", () => {
    expect(isSwitchablePermission("*")).toBe(false);
    expect(isSwitchablePermission("Finance:approve")).toBe(true);
    expect(isSwitchablePermission("Store Management:approve")).toBe(false);
    expect(permissionChangeProblem({ add: ["*"], remove: [], seen }, account)).toMatch(/cannot be changed/);
    expect(permissionChangeProblem({ add: [], remove: ["General Access"], seen }, account)).toMatch(/cannot be changed/);
  });
  it("refuses when the access changed since it was shown, and an empty change", () => {
    expect(permissionChangeProblem({ add: ["Inventory"], remove: [], seen: ["General Access"] }, account)).toMatch(/changed since/);
    expect(permissionChangeProblem({ add: [], remove: [], seen }, account)).toBe("Nothing was changed.");
  });
});

describe("disabling and enabling an account", () => {
  it("needs a reason to disable, none to enable, and never one's own account", () => {
    expect(accountStatusProblem({ disable: true, reason: "  " }, { isSelf: false, disabled: false })).toMatch(/reason/);
    expect(accountStatusProblem({ disable: true, reason: "Left the company" }, { isSelf: false, disabled: false })).toBeNull();
    expect(accountStatusProblem({ disable: false }, { isSelf: false, disabled: true })).toBeNull();
    expect(accountStatusProblem({ disable: true, reason: "Left the company" }, { isSelf: true, disabled: false })).toMatch(/your own/);
    expect(accountStatusProblem({ disable: true, reason: "Left the company" }, { isSelf: false, disabled: true })).toMatch(/already disabled/);
  });
});

describe("maintenance switch", () => {
  it("refuses a repeat and a time back online in the past", () => {
    expect(maintenanceProblem({ on: true }, { on: true }, now)).toMatch(/already on/);
    expect(maintenanceProblem({ on: false }, { on: false }, now)).toMatch(/already off/);
    expect(maintenanceProblem({ on: true, backAt: "2026-12-19T10:00:00Z" }, { on: false }, now)).toMatch(/future/);
    expect(maintenanceProblem({ on: true, backAt: "2026-12-19T13:00:00Z" }, { on: false }, now)).toBeNull();
  });
});

describe("wording", () => {
  it("keeps the first plain line of an error and only the last four digits of a number", () => {
    expect(errorHeadline("What happened: Loading coffee records failed\nModule: Store\nstack...")).toBe("Loading coffee records failed");
    expect(errorHeadline(null)).toBe("");
    expect(phoneEnding("+256 772 004165")).toBe("4165");
    expect(phoneEnding("12")).toBeNull();
  });
});
