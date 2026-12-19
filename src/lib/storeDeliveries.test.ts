import { describe, expect, it } from "vitest";

import {
  deliverySearchTerm,
  deliveryStage,
  deliveryTotals,
} from "./storeDeliveries";

describe("deliveryStage", () => {
  it("names each saved status, whatever its letter case", () => {
    expect(deliveryStage("pending")).toBe("Waiting for Quality");
    expect(deliveryStage("QUALITY_REJECTED")).toBe("Rejected by Quality");
    expect(deliveryStage("AWAITING_PRICING")).toBe("Awaiting pricing");
    expect(deliveryStage("inventory")).toBe("In stock");
    expect(deliveryStage("sold_out")).toBe("Sold");
  });

  it("shows an unknown status as saved rather than guessing", () => {
    expect(deliveryStage("on_hold")).toBe("on_hold");
    expect(deliveryStage(null)).toBe("Not set");
  });
});

describe("deliveryTotals", () => {
  it("adds kilograms and bags and counts deliveries, treating missing figures as zero", () => {
    expect(
      deliveryTotals([
        { kilograms: 1200.5, bags: 20 },
        { kilograms: "300", bags: null },
        { kilograms: null, bags: 4 },
      ]),
    ).toEqual({ deliveries: 3, kilograms: 1500.5, bags: 24 });
    expect(deliveryTotals([])).toEqual({
      deliveries: 0,
      kilograms: 0,
      bags: 0,
    });
  });
});

describe("deliverySearchTerm", () => {
  it("drops characters that would change the search filter", () => {
    expect(deliverySearchTerm("  Kasese, (Coop)%  ")).toBe("Kasese Coop");
    expect(deliverySearchTerm(undefined)).toBe("");
  });
});

describe("recording a delivery", () => {
  it("uses the Uganda calendar day", async () => {
    const { kampalaDay } = await import("./storeDeliveries");
    // 22:30 UTC on the 18th is already 01:30 on the 19th in Uganda.
    expect(kampalaDay(new Date("2026-12-18T22:30:00Z"))).toBe("2026-12-19");
    expect(kampalaDay(new Date("2026-12-18T20:59:00Z"))).toBe("2026-12-18");
  });

  it("refuses a delivery day after today or one that is not a real day", async () => {
    const { deliveryDayProblem } = await import("./storeDeliveries");
    expect(deliveryDayProblem("2026-12-19", "2026-12-19")).toBeNull();
    expect(deliveryDayProblem("2026-12-18", "2026-12-19")).toBeNull();
    expect(deliveryDayProblem("2026-12-20", "2026-12-19")).toBe(
      "The delivery day cannot be after today.",
    );
    expect(deliveryDayProblem("2026-02-30", "2026-12-19")).toBe(
      "Choose a valid delivery day.",
    );
    expect(deliveryDayProblem("19/12/2026", "2026-12-19")).toBe(
      "Choose a valid delivery day.",
    );
  });

  it("accepts only a batch number that starts with the delivery day", async () => {
    const { batchBelongsToDay } = await import("./storeDeliveries");
    expect(batchBelongsToDay("20261219003", "2026-12-19")).toBe(true);
    expect(batchBelongsToDay("20261218003", "2026-12-19")).toBe(false);
    expect(batchBelongsToDay("20261219", "2026-12-19")).toBe(false);
    expect(batchBelongsToDay("2026121900A", "2026-12-19")).toBe(false);
  });
});
