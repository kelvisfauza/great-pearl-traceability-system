import { describe, expect, it } from "vitest";

import { priceRequestProblem, priceTargetDay } from "./priceRequest";

const entry = (prices: Record<string, number>, params = {}) => ({ prices, params, iceArabica: 0, robusta: 0, exchangeRate: 0 });

describe("the day buying prices are for", () => {
  it("is today before 7 PM in Uganda", () => {
    // 15:59 UTC is 18:59 in Uganda.
    expect(priceTargetDay(new Date("2026-12-21T15:59:00Z"))).toEqual({ day: "2026-12-21", nextDay: false });
  });
  it("is tomorrow from 7 PM in Uganda", () => {
    expect(priceTargetDay(new Date("2026-12-21T16:00:00Z"))).toEqual({ day: "2026-12-22", nextDay: true });
  });
  it("uses the Uganda calendar day after midnight there", () => {
    // 22:30 UTC on the 21st is 01:30 on the 22nd in Uganda.
    expect(priceTargetDay(new Date("2026-12-21T22:30:00Z"))).toEqual({ day: "2026-12-22", nextDay: false });
  });
});

describe("sending buying prices for approval", () => {
  it("needs at least one price", () => {
    expect(priceRequestProblem(entry({}))).toBe("Enter at least one buying price.");
    expect(priceRequestProblem(entry({ drugar_local: 0 }))).toBe("Enter at least one buying price.");
  });
  it("accepts a price on the list", () => {
    expect(priceRequestProblem(entry({ drugar_local: 14800, kyarumba_sorted: 13500 }))).toBeNull();
  });
  it("refuses a price above UGX 100,000 per kg and one that is not on the list", () => {
    expect(priceRequestProblem(entry({ drugar_local: 148000 }))).toBe("The Head Office Drugar price is above UGX 100,000 per kg. Check the figure.");
    expect(priceRequestProblem(entry({ made_up: 5000 }))).toContain("not on the price list");
  });
  it("keeps quality figures between 0 and 100 percent", () => {
    expect(priceRequestProblem(entry({ drugar_local: 14800 }, { drugar_local: { moisture: 140 } }))).toBe("The Head Office Drugar quality figures are percentages between 0 and 100.");
    expect(priceRequestProblem(entry({ drugar_local: 14800 }, { drugar_local: { moisture: 14, outturn: 70, fm: 3 } }))).toBeNull();
  });
});
