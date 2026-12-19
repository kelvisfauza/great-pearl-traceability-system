import { expect, test } from "bun:test";

import { dayText, leaveDays } from "./leave-form";

test("days count both ends and refuse a backwards range", () => {
  expect(leaveDays("2026-12-24", "2026-12-28")).toBe(5);
  expect(leaveDays("2026-12-24", "2026-12-24")).toBe(1);
  expect(leaveDays("2026-12-28", "2026-12-24")).toBeNull();
  expect(leaveDays("2026-02-30", "2026-03-01")).toBeNull();
});

test("digits become a dashed day", () => {
  expect(dayText("20261224")).toBe("2026-12-24");
  expect(dayText("2026-1")).toBe("2026-1");
  expect(dayText("202612249")).toBe("2026-12-24");
});
