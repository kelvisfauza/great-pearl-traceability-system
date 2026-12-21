import { describe, expect, it } from "bun:test";

import { priceReminders } from "./price-reminders";

const now = new Date(2026, 11, 21, 9, 30);
const from = (list: ReturnType<typeof priceReminders>, id: string) => {
  const at = list.find((p) => p.id === id)?.at;
  return at && !(at instanceof Date) ? at.from : undefined;
};

describe("buying price reminders", () => {
  it("remind every morning and evening while no prices are in", () => {
    const list = priceReminders({ todaySet: false, tomorrowSet: false }, now);
    expect(list.map((p) => p.id)).toEqual(["today-0", "today-1", "tomorrow"]);
    expect(from(list, "today-0")).toBeUndefined();
    expect(from(list, "tomorrow")).toBeUndefined();
  });
  it("skip the rest of today once today's prices are in", () => {
    const list = priceReminders({ todaySet: true, tomorrowSet: false }, now);
    expect(from(list, "today-1")).toEqual(new Date(2026, 11, 22));
    expect(from(list, "tomorrow")).toBeUndefined();
  });
  it("skip tonight and tomorrow morning once tomorrow's prices are in", () => {
    const list = priceReminders({ todaySet: true, tomorrowSet: true }, now);
    expect(from(list, "today-0")).toEqual(new Date(2026, 11, 23));
    expect(from(list, "tomorrow")).toEqual(new Date(2026, 11, 22));
  });
});
