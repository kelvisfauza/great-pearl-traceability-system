import { describe, expect, it } from "vitest";

import { customerProblem, hullingCharge, hullingProblem, localPhone, paymentProblem } from "./millingEntry";

describe("recording milling work", () => {
  it("charges kilograms times the rate, and a flat UGX 3,000 under 20 kg", () => {
    expect(hullingCharge(500, 150)).toBe(75_000);
    expect(hullingCharge(20, 150)).toBe(3_000);
    expect(hullingCharge(19.5, 150)).toBe(3_000);
    expect(hullingCharge(5, 200)).toBe(3_000);
  });

  it("needs kilograms and a rate, and takes no more than the charge plus the old debt", () => {
    expect(hullingProblem({ kilograms: 0, ratePerKg: 150, amountPaid: 0 }, 0)).toBe("Enter the kilograms hulled.");
    expect(hullingProblem({ kilograms: 500, ratePerKg: 0, amountPaid: 0 }, 0)).toBe("Enter the rate per kilogram.");
    expect(hullingProblem({ kilograms: 500, ratePerKg: 150, amountPaid: 75_000 }, 0)).toBeNull();
    expect(hullingProblem({ kilograms: 500, ratePerKg: 150, amountPaid: 95_000 }, 20_000)).toBeNull();
    expect(hullingProblem({ kilograms: 500, ratePerKg: 150, amountPaid: 95_001 }, 20_000)).toBe(
      "The amount paid is more than this charge and what the customer already owes (UGX 95,000).",
    );
  });

  it("takes a payment only up to what the customer owes", () => {
    expect(paymentProblem(0, 40_000)).toBe("Enter the amount paid.");
    expect(paymentProblem(5_000, 0)).toBe("This customer does not owe anything.");
    expect(paymentProblem(40_001, 40_000)).toBe("The customer owes UGX 40,000. Enter that or less.");
    expect(paymentProblem(40_000, 40_000)).toBeNull();
  });

  it("saves phone numbers in the local form the USSD lookup uses", () => {
    expect(localPhone("+256 772 000 222")).toBe("0772000222");
    expect(localPhone("772000222")).toBe("0772000222");
    expect(localPhone("0772-000-222")).toBe("0772000222");
    expect(localPhone("  ")).toBeNull();
  });

  it("needs a name for a new customer and a whole phone number when one is given", () => {
    expect(customerProblem({ name: " ", phone: null, openingBalance: 0 })).toBe("Enter the customer's full name.");
    expect(customerProblem({ name: "Practice Farmer", phone: "07720002", openingBalance: 0 })).toBe("Enter a 10-digit phone number, or leave it empty.");
    expect(customerProblem({ name: "Practice Farmer", phone: null, openingBalance: 0 })).toBeNull();
  });
});
