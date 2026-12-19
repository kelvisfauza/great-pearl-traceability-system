import { describe, expect, it } from "vitest";

import { eudrStatusLabel, eudrTotals } from "./eudrSummary";

describe("EUDR figures", () => {
  it("adds documented and available from the documents and sold from the sales", () => {
    const totals = eudrTotals(
      [
        { total_kilograms: 1000, available_kilograms: 1000 },
        { total_kilograms: "2500.5", available_kilograms: 500 },
        { total_kilograms: 300, available_kilograms: 0 },
      ],
      [{ kilograms: 2000.5 }, { kilograms: "300" }],
    );
    expect(totals).toEqual({ documents: 3, documentedKg: 3800.5, availableKg: 1500, soldKg: 2300.5 });
  });

  it("gives no sold figure to someone who may not see sales", () => {
    expect(eudrTotals([{ total_kilograms: 100, available_kilograms: 40 }], null).soldKg).toBeNull();
  });

  it("puts saved statuses in plain words and keeps an unknown one as saved", () => {
    expect(eudrStatusLabel("partially_sold")).toBe("Partly sold");
    expect(eudrStatusLabel("sold_out")).toBe("Sold out");
    expect(eudrStatusLabel("On hold")).toBe("On hold");
    expect(eudrStatusLabel(null)).toBe("Not recorded");
  });
});
