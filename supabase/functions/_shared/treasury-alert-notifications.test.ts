import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { treasuryAdminRecipients, treasuryAlertDeliveryUpdate } from "./treasury-alert-notifications.ts";

Deno.test("Treasury alerts include active administrators and the owner once", () => {
  const recipients = treasuryAdminRecipients([
    { name: "Admin One", email: "ADMIN@example.test", role: "Administrator" },
    { name: "Admin Duplicate", email: "admin@example.test", role: "Administrator" },
    { name: "Finance", email: "finance@example.test", role: "Finance" },
    { name: "Owner", email: "fauzakusa@greatpearlcoffee.com", role: "User" },
  ]);
  assertEquals(recipients.map((recipient) => recipient.email), ["ADMIN@example.test", "fauzakusa@greatpearlcoffee.com"]);
});

Deno.test("disabled administrators are excluded", () => {
  assertEquals(treasuryAdminRecipients([{ email: "disabled@example.test", role: "Administrator", disabled: true }]), []);
});

Deno.test("a fully failed delivery releases the claim without marking the alert notified", () => {
  const update = treasuryAlertDeliveryUpdate(0, 0, 2, 2);
  assertEquals(update.notification_claimed_at, null);
  assertEquals("notified_at" in update, false);
  assertEquals(update.notification_last_error, "2 email and 2 SMS deliveries were not accepted");
});

Deno.test("an accepted delivery completes the notification claim", () => {
  const update = treasuryAlertDeliveryUpdate(1, 0, 0, 1);
  assertEquals(typeof update.notified_at, "string");
  assertEquals(update.notification_claimed_at, null);
});

