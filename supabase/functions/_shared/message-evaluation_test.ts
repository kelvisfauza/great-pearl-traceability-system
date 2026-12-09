import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { isRepeat } from "./message-evaluation.ts";

const reminder = "Great Agro Coffee: You have not signed in yet. Please sign in.";

Deno.test("same reminder to the same phone is a repeat", () => {
  assertEquals(isRepeat(reminder, "attendance_reminder", [{ message_content: reminder }]), true);
});
Deno.test("spacing and case differences still count as a repeat", () => {
  assertEquals(isRepeat(reminder.toUpperCase() + "  ", "attendance_reminder", [{ message_content: reminder }]), true);
});
Deno.test("a different amount is new information, not a repeat", () => {
  assertEquals(isRepeat("You received UGX 3,000", "lunch", [{ message_content: "You received UGX 5,000" }]), false);
});
Deno.test("codes are never blocked as repeats", () => {
  assertEquals(isRepeat("Your code is 1234", "login_verification", [{ message_content: "Your code is 1234" }]), false);
  assertEquals(isRepeat("Your code is 1234", "tx:withdrawal-verification", [{ message_content: "Your code is 1234" }]), false);
});
Deno.test("nothing sent before means no repeat", () => {
  assertEquals(isRepeat(reminder, "attendance_reminder", []), false);
});
import { usesBulkSms, isAiBlockExempt } from "./message-evaluation.ts";

Deno.test("money messages and company announcements use BulkSMS", () => {
  assertEquals(usesBulkSms("salary_credited"), true);
  assertEquals(usesBulkSms("tx:admin-wallet-operation"), true);
  assertEquals(usesBulkSms("company_broadcast"), true);
});
Deno.test("reminders, loyalty, job and approval-code texts no longer use BulkSMS", () => {
  for (const t of ["attendance_reminder", "loyalty_daily_credit", "job_application", "admin_approval_code", "procurement_reminder", "quotation_reply", "loan_reminder"])
    assertEquals(usesBulkSms(t), false, t);
});
Deno.test("AI may never block codes or money messages", () => {
  assertEquals(isAiBlockExempt("login_verification"), true);
  assertEquals(isAiBlockExempt("salary_credited"), true);
  assertEquals(isAiBlockExempt("attendance_reminder"), false);
});
