import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { guaranteedDefaultLimitFactor, guarantorForBorrower, recoveryLimitFactor } from "./loan-easing.ts";

Deno.test("two or more guarantor recoveries cut the offer by 70% instead of refusing", () => {
  assertEquals(recoveryLimitFactor(0), 1);
  assertEquals(recoveryLimitFactor(1), 0.5);
  assertEquals(recoveryLimitFactor(2), 0.3);
  assertEquals(recoveryLimitFactor(5), 0.3);
});

Deno.test("guaranteed loans that defaulted cut the offer instead of refusing", () => {
  assertEquals(guaranteedDefaultLimitFactor(0), 1);
  assertEquals(guaranteedDefaultLimitFactor(1), 0.6);
  assertEquals(guaranteedDefaultLimitFactor(3), 0.4);
});

Deno.test("a borrower's evaluation keeps no guarantor finances", () => {
  const kept = guarantorForBorrower({ email: "a@example.com", name: "A", capacity: 0, salary: 900000, wallet_balance: 5 } as never);
  assertEquals(kept, { email: "a@example.com", name: "A", can_stand: false });
});
