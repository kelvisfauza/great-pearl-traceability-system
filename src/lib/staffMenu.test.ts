import { describe, expect, it } from "vitest";

import { staffMenu } from "./staffMenu";

const names = (role: string, permissions: string[]) =>
  staffMenu({ role, permissions }).flatMap((section) => section.items.map((item) => item.name));

describe("staffMenu", () => {
  it("shows a department only to staff with its permission", () => {
    const menu = names("User", ["Store Management:view"]);
    expect(menu).toContain("Store Management");
    expect(menu).toContain("Sampling Orders");
    expect(menu).not.toContain("Finance");
    expect(menu).not.toContain("Quality Control");
  });

  it("keeps admin-only pages from other staff, even with the department's permission", () => {
    const menu = names("Manager", ["Human Resources", "Finance", "Reports"]);
    expect(menu).toContain("Human Resources");
    expect(menu).not.toContain("Leave Requests");
    expect(menu).not.toContain("Approvals");
    expect(menu).not.toContain("Treasury Pool");
    expect(menu).not.toContain("Excel Reports");
  });

  it("shows administrators every department", () => {
    const menu = names("Administrator", []);
    for (const name of ["Approvals", "Finance", "Store Management", "Leave Requests", "Treasury Pool"]) {
      expect(menu).toContain(name);
    }
  });

  it("gives operational-only staff Operational Reports, never Reports or the dashboard", () => {
    const menu = names("User", ["Operational Reports"]);
    expect(menu).toContain("Operational Reports");
    expect(menu).not.toContain("Reports");
    expect(menu).not.toContain("Dashboard");
    expect(menu).not.toContain("Finance");
  });

  it("limits trainees to their training departments", () => {
    const menu = names("Trainee", ["*"]);
    expect(menu).toContain("Store Management");
    expect(menu).toContain("Procurement");
    expect(menu).not.toContain("Procurement Review");
    expect(menu).not.toContain("Human Resources");
    expect(menu).not.toContain("Work Tasks");
    expect(menu).not.toContain("Christmas Gifts");
  });

  it("lists Christmas Gifts for staff, where approvers find the gifts and saved vouchers", () => {
    expect(names("User", ["General Access"])).toContain("Christmas Gifts");
    expect(names("Administrator", ["*"])).toContain("Christmas Gifts");
  });
});
