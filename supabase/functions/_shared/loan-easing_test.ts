import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { guaranteedDefaultLimitFactor, guarantorForBorrower, overdraftPosture, recoveryLimitFactor } from "./loan-easing.ts";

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

Deno.test("a closed overdraft beside the active one does not stop the check or add risk", () => {
  const p = overdraftPosture([
    { status: "active", outstanding_balance: 0, frozen: false, first_negative_at: null },
    { status: "closed", outstanding_balance: 0, frozen: true, first_negative_at: "2026-01-01T00:00:00Z" },
  ]);
  assertEquals(p, { active: true, outstanding: 0, frozen: false, staleDays: 0 });
});

Deno.test("every account that still owes counts, from the oldest unpaid day", () => {
  const now = Date.parse("2026-12-30T00:00:00Z");
  const p = overdraftPosture([
    { status: "active", outstanding_balance: 20000, frozen: false, first_negative_at: "2026-12-20T00:00:00Z" },
    { status: "closed", outstanding_balance: 5000, frozen: true, first_negative_at: "2026-10-01T00:00:00Z" },
  ], now);
  assertEquals(p, { active: true, outstanding: 25000, frozen: true, staleDays: 90 });
});

Deno.test("no overdraft account means no overdraft risk", () => {
  assertEquals(overdraftPosture([]), { active: false, outstanding: 0, frozen: false, staleDays: 0 });
});
