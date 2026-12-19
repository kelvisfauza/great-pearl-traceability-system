import { describe, expect, it } from "vitest";

import { deliverySearchTerm, deliveryStage, deliveryTotals } from "./storeDeliveries";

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
    expect(deliveryTotals([])).toEqual({ deliveries: 0, kilograms: 0, bags: 0 });
  });
});

describe("deliverySearchTerm", () => {
  it("drops characters that would change the search filter", () => {
    expect(deliverySearchTerm("  Kasese, (Coop)%  ")).toBe("Kasese Coop");
    expect(deliverySearchTerm(undefined)).toBe("");
  });
});
