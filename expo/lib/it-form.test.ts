import { expect, test } from "bun:test";

import { minutesText, permissionDiff, shiftDay, sinceText } from "./it-form";

test("sends only what was switched", () => {
  expect(permissionDiff(["General Access", "Store Management:view"], ["General Access", "Inventory:view"])).toEqual({ add: ["Inventory:view"], remove: ["Store Management:view"] });
  expect(permissionDiff(["Reports"], ["Reports"])).toEqual({ add: [], remove: [] });
});

test("says how long ago in plain words", () => {
  const now = new Date("2026-12-19T11:00:00Z").getTime();
  expect(sinceText("2026-12-19T10:59:40Z", now)).toBe("Just now");
  expect(sinceText("2026-12-19T10:48:00Z", now)).toBe("12 min ago");
  expect(sinceText("2026-12-19T08:00:00Z", now)).toBe("3 h ago");
  expect(sinceText("2026-12-18T08:00:00Z", now)).toBe("Yesterday");
  expect(sinceText(null, now)).toBe("Never");
  expect(minutesText(65)).toBe("1 h 5 min");
  expect(minutesText(null)).toBe("");
});

test("steps a day across a month end", () => {
  expect(shiftDay("2026-12-01", -1)).toBe("2026-11-30");
  expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
});
