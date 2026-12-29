import { describe, expect, it } from "vitest";

import { saleProblem, saleTotal, type SaleContext, type SaleEntry } from "./saleEntry";

const entry: SaleEntry = { date: "2026-12-21", coffeeType: "Arabica", kg: 2630, unitPrice: 14_700, truck: "UAU 743Q", driver: "Practice Driver" };
const context: SaleContext = { today: "2026-12-21", yesterday: "2026-12-20", customerActive: true, availableKg: 5000, duplicate: false };
const problem = (e: Partial<SaleEntry>, c: Partial<SaleContext> = {}) => saleProblem({ ...entry, ...e }, { ...context, ...c });

describe("recording a sale", () => {
  it("accepts a complete sale within stock, for today or any earlier day", () => {
    expect(problem({})).toBeNull();
    expect(problem({ date: "2026-12-20", moisture: 12.5, kg: 5000 })).toBeNull();
  });
  it("works the total out in whole shillings", () => {
    expect(saleTotal(2630, 14_700)).toBe(38_661_000);
    expect(saleTotal(10.5, 14_701)).toBe(154_361);
  });
  it("accepts an older day and refuses a future or impossible one", () => {
    expect(problem({ date: "2026-12-19" })).toBeNull();
    expect(problem({ date: "2026-11-03" })).toBeNull();
    expect(problem({ date: "2026-12-22" })).toBe("The sale day cannot be after today.");
    expect(problem({ date: "2026-02-30" })).toBe("Choose a valid sale day.");
  });
  it("refuses a customer who is not on the list", () => {
    expect(problem({}, { customerActive: false })).toBe("Choose a customer from the list.");
  });
  it("refuses more than is in stock, and a coffee with no stock", () => {
    expect(problem({ kg: 5000.5 })).toBe("Only 5,000 kg of Arabica is in stock. You cannot sell 5,000.5 kg.");
    expect(problem({ coffeeType: "FAQ" }, { availableKg: null })).toBe("There is no FAQ in stock to sell.");
  });
  it("needs kilograms, a whole-shilling price, the truck and the driver", () => {
    expect(problem({ kg: 0 })).toBe("Enter the kilograms sold.");
    expect(problem({ unitPrice: 0 })).toBe("Enter the price per kilogram in whole shillings.");
    expect(problem({ unitPrice: 14_700.5 })).toBe("Enter the price per kilogram in whole shillings.");
    expect(problem({ unitPrice: 1_000_001 })).toMatch(/too high/);
    expect(problem({ truck: " " })).toBe("Enter the truck's number plate.");
    expect(problem({ driver: "" })).toBe("Enter the driver's name.");
    expect(problem({ moisture: 120 })).toMatch(/moisture/);
  });
  it("refuses the same sale saved twice", () => {
    expect(problem({}, { duplicate: true })).toMatch(/already saved/);
  });
});
