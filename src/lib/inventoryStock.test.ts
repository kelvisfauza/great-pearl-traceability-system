import { describe, expect, it } from "vitest";

import { batchStatusLabel, stockSummary } from "./inventoryStock";

describe("stock overview", () => {
  it("counts only what is left in batches that are not sold out", () => {
    const summary = stockSummary([
      { status: "active", coffee_type: "Arabica", total_kilograms: 1000, remaining_kilograms: 1000 },
      { status: "selling", coffee_type: "Arabica", total_kilograms: 2000, remaining_kilograms: 500 },
      { status: "active", coffee_type: "Robusta", total_kilograms: 300, remaining_kilograms: "300" },
      { status: "active", coffee_type: "Mixed", total_kilograms: 200, remaining_kilograms: 200 },
      { status: "sold_out", coffee_type: "Robusta", total_kilograms: 900, remaining_kilograms: 0 },
    ]);
    expect(summary).toEqual({
      activeBatches: 4,
      soldOutBatches: 1,
      availableKg: 2000,
      robustaKg: 300,
      arabicaKg: 1500,
      remainingPercent: (2000 / 3500) * 100,
    });
  });

  it("shows nothing remaining when there is no stock", () => {
    expect(stockSummary([]).remainingPercent).toBe(0);
  });

  it("names a batch's status in plain words", () => {
    expect(batchStatusLabel("sold_out")).toBe("Sold out");
    expect(batchStatusLabel("selling")).toBe("Selling");
    expect(batchStatusLabel("active")).toBe("In stock");
  });
});
