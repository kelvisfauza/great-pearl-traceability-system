import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { loyaltyMessage, notificationOutcome } from "./messages.ts";

Deno.test("loyalty confirmation uses the saved employee amount and earning period", () => {
  const message = loyaltyMessage({ employee_name: "Muhindo Reagan", amount: 16696, period_from: "2026-09-17", period_to: "2026-12-07", ledger_reference: "LOYALTY-ARREARS-test" });
  assertEquals(message.includes("UGX 16,696"), true);
  assertEquals(message.includes("17 September 2026 to 7 December 2026"), true);
  assertEquals(message.includes("loyalty rewards"), true);
  assertEquals(message.includes("overtime"), false);
});
Deno.test("zero or invalid credits cannot produce a received confirmation", () => {
  for (const amount of [0, -1, "invalid"]) assertThrows(() => loyaltyMessage({ employee_name: "Staff", amount, period_from: "2026-09-17", period_to: "2026-12-07", ledger_reference: "test" }));
});
Deno.test("email business failures are not reported as sent", () => assertEquals(notificationOutcome("email", { ok: true, success: true, email_status: "failed" }, null), "failed"));
Deno.test("SMS rejection is not reported as accepted", () => assertEquals(notificationOutcome("sms", { success: false }, null), "failed"));
Deno.test("unknown transport results remain uncertain and cannot be retried automatically", () => assertEquals(notificationOutcome("sms", null, new Error("timeout")), "uncertain"));
Deno.test("disabled-recipient suppression stays skipped", () => assertEquals(notificationOutcome("sms", { blocked: true, success: false }, null), "skipped"));
Deno.test("provider acceptance does not claim handset delivery", () => assertEquals(notificationOutcome("sms", { success: true }, null), "accepted"));
Deno.test("central sender queued retries are reported as queued, not received", () => assertEquals(notificationOutcome("sms", { success: false, queued_for_retry: true }, null), "queued"));