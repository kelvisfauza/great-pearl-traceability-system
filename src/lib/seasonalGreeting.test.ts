import { describe, expect, it } from "vitest";

import { activeGreeting, greetingProblem, readGreeting } from "./seasonalGreeting";

const saved = { look: "new_year", headline: "Happy New Year", message: "Wishing you a prosperous 2027", starts: "2027-01-01", ends: "2027-01-31", celebrate: true };

describe("seasonal greeting", () => {
  it("shows only from the first day to the last day, in Uganda time", () => {
    expect(activeGreeting(saved, new Date("2027-01-02T10:00:00Z"))?.headline).toBe("Happy New Year");
    // 21:30 UTC on 31 Dec is already 1 Jan in Uganda; 21:30 UTC on 31 Jan is already 1 Feb there.
    expect(activeGreeting(saved, new Date("2026-12-31T21:30:00Z"))).not.toBeNull();
    expect(activeGreeting(saved, new Date("2026-12-31T20:30:00Z"))).toBeNull();
    expect(activeGreeting(saved, new Date("2027-01-31T20:30:00Z"))).not.toBeNull();
    expect(activeGreeting(saved, new Date("2027-01-31T21:30:00Z"))).toBeNull();
  });

  it("shows nothing when the look is none or nothing is saved", () => {
    expect(activeGreeting({ ...saved, look: "none" }, new Date("2027-01-02T10:00:00Z"))).toBeNull();
    expect(activeGreeting(null, new Date("2027-01-02T10:00:00Z"))).toBeNull();
    expect(readGreeting({ look: "fireworks", starts: "2027-02-31" })).toMatchObject({ look: "none", starts: "" });
  });

  it("refuses a greeting without words or with the days the wrong way round", () => {
    expect(greetingProblem(readGreeting(saved))).toBeNull();
    expect(greetingProblem(readGreeting({ ...saved, headline: "" }))).toContain("Write the greeting");
    expect(greetingProblem(readGreeting({ ...saved, ends: "2026-12-31" }))).toContain("last day");
    expect(greetingProblem(readGreeting({ ...saved, look: "none", headline: "" }))).toBeNull();
  });
});
