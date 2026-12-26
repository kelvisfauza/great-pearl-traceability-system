import { describe, expect, it } from "bun:test";

import { partProblem, typedAmount } from "./pay-part";

describe("paying a part from the phone", () => {
  it("reads typed amounts", () => {
    expect(typedAmount("90,000")).toBe(90000);
    expect(typedAmount("9o")).toBeNull();
  });
  it("refuses more than the balance, and a send with no number", () => {
    const base = { balance: 90000, method: "cash", phone: "", hasSavedPhone: false };
    expect(partProblem({ ...base, amountText: "90000" })).toBeNull();
    expect(partProblem({ ...base, amountText: "90001" })).toContain("more than the balance");
    expect(partProblem({ ...base, amountText: "5000", method: null })).toContain("Choose how");
    expect(partProblem({ ...base, amountText: "5000", method: "yo" })).toContain("Enter the mobile money number");
    expect(partProblem({ ...base, amountText: "5000", method: "yo", phone: "0772 123456" })).toBeNull();
    expect(partProblem({ ...base, amountText: "5000", method: "yo", phone: "12345" })).toContain("valid mobile money number");
    expect(partProblem({ ...base, amountText: "5000", method: "gosentepay", hasSavedPhone: true })).toBeNull();
  });
});
