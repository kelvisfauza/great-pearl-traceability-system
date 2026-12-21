import { describe, expect, it } from "vitest";

import { customerProblem, monthBefore, salesMonths } from "./salesSummary";

describe("the month's sales", () => {
  const rows = [
    { date: "2026-12-03", weight: 1000, total_amount: 14_000_000 },
    { date: "2026-12-20", weight: "500.5", total_amount: "7007000" },
    { date: "2026-11-30", weight: 2630, total_amount: 38_661_000 },
    { date: "2026-10-31", weight: 900, total_amount: 1 },
  ];
  it("counts sales by the sale day's month", () => {
    expect(salesMonths(rows, "2026-12-21")).toEqual({
      thisMonth: { kg: 1500.5, value: 21_007_000, sales: 2 },
      lastMonth: { kg: 2630, value: 38_661_000, sales: 1 },
    });
  });
  it("takes December as the month before January", () => {
    expect(monthBefore("2027-01")).toBe("2026-12");
  });
});

describe("a new customer", () => {
  const good = { name: "Practice Buyer Ltd", country: "Uganda", email: "buyer@example.com" };
  it("is accepted with a name, a country and an email", () => {
    expect(customerProblem(good, [])).toBeNull();
    expect(customerProblem({ ...good, phone: "+256 700 000000" }, [])).toBeNull();
  });
  it("needs each required answer", () => {
    expect(customerProblem({ ...good, name: " " }, [])).toBe("Enter the customer's name.");
    expect(customerProblem({ ...good, country: "" }, [])).toBe("Enter the customer's country.");
    expect(customerProblem({ ...good, email: "buyer" }, [])).toBe("Enter the customer's email address.");
    expect(customerProblem({ ...good, phone: "call me" }, [])).toBe("Enter the phone number in digits, or leave it empty.");
  });
  it("is refused when the name is already saved, whatever the capitals and spacing", () => {
    expect(customerProblem(good, ["PRACTICE  BUYER LTD"])).toBe("Practice Buyer Ltd is already a customer.");
  });
});
