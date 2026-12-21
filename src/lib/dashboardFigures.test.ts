import { describe, expect, it } from "vitest";

import { changePercent, dashboardFigures, ugandaMonthStart, type DeliveryRow } from "./dashboardFigures";

const row = (date: string, kilograms: number, created_at: string, batch_number = "B1", bags = 1): DeliveryRow => ({ date, kilograms, bags, batch_number, created_at });

describe("change against an earlier figure", () => {
  it("is the whole-number percentage", () => {
    expect(changePercent(150, 100)).toBe(50);
    expect(changePercent(50, 100)).toBe(-50);
  });
  it("is not stated when there is nothing to compare against", () => {
    expect(changePercent(500, 0)).toBeNull();
  });
});

describe("the Uganda month", () => {
  it("starts at midnight in Uganda, three hours before UTC", () => {
    expect(ugandaMonthStart(new Date("2026-12-21T12:00:00Z")).toISOString()).toBe("2026-11-30T21:00:00.000Z");
    expect(ugandaMonthStart(new Date("2026-12-21T12:00:00Z"), -1).toISOString()).toBe("2026-10-31T21:00:00.000Z");
  });
  it("has already turned over late on the last UTC evening", () => {
    expect(ugandaMonthStart(new Date("2026-12-31T22:00:00Z")).toISOString()).toBe("2026-12-31T21:00:00.000Z");
  });
});

describe("dashboard figures", () => {
  // 22:30 UTC on the 20th is 01:30 on the 21st in Uganda.
  const now = new Date("2026-12-20T22:30:00Z");
  const recent = [
    row("2026-12-21", 300, "2026-12-20T22:00:00Z", "B3"),
    row("2026-12-20", 150.5, "2026-12-20T08:00:00Z", "B2", 2),
    row("2026-12-20", 49.5, "2026-12-20T09:00:00Z", "B2", 1),
  ];
  const entered = [...recent, row("2026-11-30", 1000, "2026-11-30T20:59:00Z", "A1", 10), row("2026-11-30", 80, "2026-11-30T21:00:00Z", "B0")];
  const figures = dashboardFigures(recent, entered, now);

  it("counts today and yesterday by the Uganda day", () => {
    expect(figures.today).toEqual({ kg: 300, bags: 1, deliveries: 1 });
    expect(figures.yesterday).toEqual({ kg: 200, bags: 3, deliveries: 2 });
    expect(figures.changeOnYesterday).toBe(50);
  });
  it("lists seven days, newest first, with empty days at zero", () => {
    expect(figures.days.map((d) => d.day)).toEqual(["2026-12-21", "2026-12-20", "2026-12-19", "2026-12-18", "2026-12-17", "2026-12-16", "2026-12-15"]);
    expect(figures.days[2]).toEqual({ day: "2026-12-19", kg: 0, bags: 0, deliveries: 0 });
  });
  it("splits this month from last month at midnight in Uganda and counts each batch once", () => {
    expect(figures.thisMonth).toEqual({ kg: 580, bags: 5, deliveries: 4, batches: 3 });
    expect(figures.lastMonth).toEqual({ kg: 1000, bags: 10, deliveries: 1, batches: 1 });
    expect(figures.changeOnLastMonth).toBe(-42);
  });
});
