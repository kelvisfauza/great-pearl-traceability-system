import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { cashSourceOf, cashSourceProblem } from "./cash-source.ts";

Deno.test("a cash payout keeps the source Finance chose", () => {
  assertEquals(cashSourceOf("cash", "bank"), "bank");
  assertEquals(cashSourceOf("cash", "office"), "office");
});

Deno.test("no answer is never read as bank money", () => {
  assertEquals(cashSourceOf("cash", undefined), null);
  assertEquals(cashSourceOf("cash", "anything"), null);
  assertEquals(cashSourceProblem("cash", undefined), null);
});

Deno.test("a cash source on a mobile money payment is refused", () => {
  assertEquals(cashSourceOf("gosente", "bank"), null);
  assertEquals(cashSourceProblem("yo", "bank"), "A cash source only applies to a cash payment.");
  assertEquals(cashSourceProblem("cash", "till"), "Choose bank money or office cash.");
});
