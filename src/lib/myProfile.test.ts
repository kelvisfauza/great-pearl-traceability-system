import { describe, expect, it } from "vitest";

import { profileChanges, profileProblem } from "./myProfile";

describe("own profile from the phone", () => {
  it("saves the phone in the local form and leaves untouched fields out", () => {
    expect(profileChanges({ phone: "+256 772 004165" })).toEqual({ phone: "0772004165" });
    expect(profileChanges({ address: "  Kasese  " })).toEqual({ address: "Kasese" });
  });
  it("refuses a phone that is not 10 digits, emptied fields and an empty change", () => {
    expect(profileProblem({ phone: "07720041" })).toMatch(/10 digits/);
    expect(profileProblem({ phone: "" })).toMatch(/10 digits/);
    expect(profileProblem({ address: " " })).toMatch(/address/);
    expect(profileProblem({ emergencyContact: "" })).toMatch(/emergency/);
    expect(profileProblem({})).toBe("Nothing was changed.");
    expect(profileProblem({ phone: "0772004165", emergencyContact: "Ben 0772000111" })).toBeNull();
  });
});
