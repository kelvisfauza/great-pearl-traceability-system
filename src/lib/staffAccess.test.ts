import { describe, expect, it } from "vitest";

import { staffAccess } from "./staffAccess";

const active = { disabled: false, status: "Active" };
const trusted = { is_trusted: true, rejected_at: null };

describe("phone sign-in access", () => {
  it("blocks a disabled account even on an approved phone", () => {
    expect(staffAccess({ disabled: true, status: "Active" }, trusted)).toBe("disabled");
  });

  it("blocks an account whose status is not active", () => {
    expect(staffAccess({ disabled: false, status: "Suspended" }, trusted)).toBe("disabled");
  });

  it("blocks a sign-in with no staff record", () => {
    expect(staffAccess(null, trusted)).toBe("no_staff_record");
  });

  it("lets an active account in on an approved phone without a code", () => {
    expect(staffAccess(active, trusted)).toBe("granted");
  });

  it("asks for the verification code on a phone never seen before", () => {
    expect(staffAccess(active, null)).toBe("code_required");
  });

  it("asks for the verification code while a phone awaits approval", () => {
    expect(staffAccess(active, { is_trusted: false, rejected_at: null })).toBe("code_required");
  });

  it("blocks a phone that was rejected", () => {
    expect(staffAccess(active, { is_trusted: false, rejected_at: "2026-12-01T08:00:00Z" })).toBe("device_blocked");
  });
});
