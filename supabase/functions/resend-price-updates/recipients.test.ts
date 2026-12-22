import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { dedupePhones, inTurn, priceRecipients } from "./recipients.ts";

Deno.test("one person is texted once however the number was typed", () => {
  assertEquals(dedupePhones(["0772272455", "+256772272455", "256772272455", "772272455", null, "12"]), ["+256772272455"]);
});

Deno.test("trainees get every number, and nobody is in two lists", () => {
  const texts = priceRecipients(
    [
      { phone: "0700000001", role: "User" },
      { phone: "0700000002", alt_phone: "0700000003", role: "Trainee" },
      { phone: null, role: "User" },
    ],
    ["0700000001", "0700000009", "0700000009"],
  );
  assertEquals(texts.staff, ["+256700000001"]);
  assertEquals(texts.trainees, ["+256700000002", "+256700000003"]);
  assertEquals(texts.suppliers, ["+256700000009"]);
});

Deno.test("every job runs once even when one fails", async () => {
  const done: number[] = [];
  await inTurn([1, 2, 3, 4, 5], 2, async (n) => {
    if (n === 3) throw new Error("no");
    done.push(n);
  });
  assertEquals(done.sort(), [1, 2, 4, 5]);
});
