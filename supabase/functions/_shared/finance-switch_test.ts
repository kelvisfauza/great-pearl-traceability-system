import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { isCompanySideRefusal, phoneNetwork, pickPayoutProvider, pickYoApprover, switchExpired, switchWait, yoMoneyFor } from "./finance-switch.ts";

Deno.test("only a refusal about our own payout account pauses withdrawals", () => {
  assertEquals(isCompanySideRefusal('GosentePay: {"status":"insufficientBalance","message":"Insufficient wallet balance. You need UGX 31,600"}'), true);
  assertEquals(isCompanySideRefusal("Your IP address is not permitted to carry out transactions on this account."), true);
  assertEquals(isCompanySideRefusal("Invalid recipient phone number"), false);
  assertEquals(isCompanySideRefusal("GosentePay outcome is uncertain: timeout. Do not retry"), false);
  assertEquals(isCompanySideRefusal("Insufficient balance; Wallet restoration failed: x"), false);
  assertEquals(isCompanySideRefusal(null), false);
});

const base = { amount: 20000, gosenteEnabled: true, gosenteBalance: 100000, gosenteFee: 1800, gosenteMax: 1000000, yoEnabled: true, yoBalance: 50000 as number | null, yoMax: 5000000 };
Deno.test("GosentePay pays when it has the money; Yo only when GosentePay is short", () => {
  assertEquals(pickPayoutProvider(base), "gosente");
  assertEquals(pickPayoutProvider({ ...base, gosenteBalance: 21799 }), "yo");
  assertEquals(pickPayoutProvider({ ...base, gosenteBalance: 21800 }), "gosente");
});
Deno.test("neither has the money, or Yo's balance is not known: wait, send nothing", () => {
  assertEquals(pickPayoutProvider({ ...base, gosenteBalance: 0, yoBalance: 20499 }), null);
  assertEquals(pickPayoutProvider({ ...base, gosenteBalance: 0, yoBalance: 20500 }), "yo");
  assertEquals(pickPayoutProvider({ ...base, gosenteBalance: 0, yoBalance: null }), null);
  assertEquals(pickPayoutProvider({ ...base, gosenteBalance: 0, yoEnabled: false }), null);
});

Deno.test("Yo money is read for the phone's own network and only from a recent reading", () => {
  const balances = [{ currency: "UGX-MTNMM", balance: 56856 }, { currency: "UGX-MTNAT", balance: 55000 }, { currency: "UGX-WTLMM", balance: 2010 }];
  const now = Date.parse("2027-01-02T12:00:00Z");
  assertEquals(phoneNetwork("256778536681"), "MTN");
  assertEquals(phoneNetwork("0701234567"), "AIRTEL");
  assertEquals(phoneNetwork("256711111111"), null);
  assertEquals(yoMoneyFor("256778536681", balances, now - 3600_000, now), 56856);
  assertEquals(yoMoneyFor("256701234567", balances, now - 3600_000, now), 2010);
  assertEquals(yoMoneyFor("256778536681", balances, now - 4 * 3600_000, now), null);
  assertEquals(yoMoneyFor("256711111111", balances, now, now), null);
  assertEquals(yoMoneyFor("256778536681", null, now, now), null);
});

Deno.test("the administrator asked least recently is chosen, never the person being paid", () => {
  const admins = [{ email: "a@x.com", name: "Ann", phone: "256770000001" }, { email: "b@x.com", name: "Ben", phone: "256770000002" }, { email: "c@x.com", name: "Cat", phone: "" }];
  assertEquals(pickYoApprover(admins, [], null)?.email, "a@x.com");
  assertEquals(pickYoApprover(admins, ["a@x.com"], null)?.email, "b@x.com");
  assertEquals(pickYoApprover(admins, ["b@x.com", "a@x.com"], null)?.email, "a@x.com");
  assertEquals(pickYoApprover(admins, [], "A@x.com")?.email, "b@x.com");
  assertEquals(pickYoApprover([{ email: "c@x.com", name: "Cat", phone: "" }], [], null), null);
});

Deno.test("the 12 hours run from the first refusal and are not restarted by a retry", () => {
  const t0 = Date.parse("2027-01-02T08:00:00Z");
  const first = switchWait(null, "gosente", "Insufficient wallet balance", t0);
  assertEquals(first.expires_at, "2027-01-02T20:00:00.000Z");
  assertEquals(first.attempts, 1);
  const again = switchWait(first as unknown as Record<string, unknown>, "yo", "Insufficient balance", t0 + 5 * 3600_000);
  assertEquals(again.since, first.since);
  assertEquals(again.expires_at, first.expires_at);
  assertEquals(again.attempts, 2);
  assertEquals(switchExpired(again as unknown as Record<string, unknown>, t0 + 11 * 3600_000), false);
  assertEquals(switchExpired(again as unknown as Record<string, unknown>, t0 + 12 * 3600_000), true);
  assertEquals(switchExpired({ state: "cleared" }, t0 + 99 * 3600_000), false);
});
