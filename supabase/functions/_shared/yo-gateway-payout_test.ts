import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { gatewayNarrative, gatewayResultToYo, yoPayout } from "./yo-payments.ts";

const blank = { duplicate: false, transactionRef: null, statusCode: null, statusMessage: null };
const ON = { YO_GATEWAY_ENABLED: "true", YO_GATEWAY_URL: "https://gateway.invalid", YO_GATEWAY_KEY_ID: "prod-test", YO_GATEWAY_HMAC_SECRET: "x".repeat(40), YO_API_USERNAME: "u", YO_API_PASSWORD: "p" };

async function withEnv(env: Record<string, string>, reply: (url: string) => Response | Promise<Response>, run: (urls: string[]) => Promise<void>) {
  const names = Object.keys(ON);
  const before = names.map((n) => Deno.env.get(n));
  names.forEach((n) => env[n] === undefined ? Deno.env.delete(n) : Deno.env.set(n, env[n]));
  const realFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (input: any) => { urls.push(String(input)); return await reply(String(input)); }) as typeof fetch;
  try { await run(urls); } finally {
    globalThis.fetch = realFetch;
    names.forEach((n, i) => before[i] === undefined ? Deno.env.delete(n) : Deno.env.set(n, before[i]!));
  }
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const pay = (extra: Record<string, unknown> = {}) => yoPayout({ phone: "256770000000", amount: 1000, narrative: "Synthetic test", privateRef: "AR-test0001-1", unclear: "throw", ...extra });

Deno.test("an unclear answer from the payment server is thrown, never reported as a failure", async () => {
  await assertRejects(async () => gatewayResultToYo({ ...blank, outcome: "uncertain", reason: "gateway_unreachable_or_timed_out" }, "AR-1"));
  await withEnv(ON, () => { throw new Error("network"); }, async () => { await assertRejects(() => pay()); });
  await withEnv(ON, () => json(500, { error: "internal_error" }), async () => { await assertRejects(() => pay()); });
});

Deno.test("a refusal before Yo was asked is a plain failure, so the money can be restored", async () => {
  await withEnv(ON, () => json(503, { error: "payouts_disabled" }), async () => {
    const r = await pay();
    assertEquals(r.success, false);
    assertEquals(/refused this request before asking Yo/.test(r.errorMessage || ""), true);
  });
});

Deno.test("accepted and waiting-for-authorisation answers keep today's meaning", async () => {
  assertEquals(gatewayResultToYo({ ...blank, outcome: "succeeded", reason: "provider_ok", transactionRef: "T1" }, "AR-1"), { success: true, transactionRef: "T1", statusMessage: "Transaction accepted" });
  const waiting = gatewayResultToYo({ ...blank, outcome: "pending", reason: "provider_awaiting_authorization", statusCode: "-22" }, "AR-1");
  assertEquals(waiting.success, false);
  assertEquals(/StatusCode:\s*-22/.test(waiting.statusMessage || ""), true);
  const low = gatewayResultToYo({ ...blank, outcome: "failed", reason: "provider_rejected", statusCode: "-13", statusMessage: "Low balance" }, "AR-1");
  assertEquals(low.errorMessage, "Company mobile money disbursement account has insufficient float");
});

Deno.test("the payment server is used only when switched on and given a saved reference, whole shillings and a 256 number", async () => {
  const yoOk = () => new Response("<Response><Status>OK</Status><TransactionReference>D1</TransactionReference></Response>");
  await withEnv({ ...ON, YO_GATEWAY_ENABLED: "false" }, yoOk, async (urls) => { assertEquals((await pay()).transactionRef, "D1"); assertEquals(urls[0].includes("yo.co.ug"), true); });
  await withEnv(ON, yoOk, async (urls) => { await pay({ amount: 1000.5 }); assertEquals(urls[0].includes("yo.co.ug"), true); });
  await withEnv(ON, yoOk, async (urls) => { await pay({ privateRef: "bad ref!" }); assertEquals(urls[0].includes("yo.co.ug"), true); });
  await withEnv(ON, yoOk, async (urls) => { await pay({ privateRef: undefined }); assertEquals(urls[0].includes("yo.co.ug"), true); });
  await withEnv(ON, () => json(200, { state: "succeeded", state_reason: "provider_ok", duplicate: false, provider: { transaction_reference: "G1" } }), async (urls) => {
    assertEquals((await pay()).transactionRef, "G1");
    assertEquals(urls, ["https://gateway.invalid/v1/yo/payouts"]);
  });
});

Deno.test("narrative is made plain single-line text", () => {
  assertEquals(gatewayNarrative(" Withdrawal:\n Cash\tout  "), "Withdrawal: Cash out");
  assertEquals(gatewayNarrative("x"), "Payment");
});

Deno.test("by default an unclear answer is kept like awaiting authorisation: not a success, not a refundable failure", async () => {
  await withEnv(ON, () => json(502, null), async () => {
    const r = await pay({ unclear: undefined });
    assertEquals(r.success, false);
    assertEquals(r.uncertain, true);
    assertEquals(r.transactionRef, "AR-test0001-1");
    assertEquals(/StatusCode:\s*-22/.test(r.statusMessage || "") && (r.statusMessage || "").includes("-22"), true);
    assertEquals(r.errorMessage, undefined);
  });
});

Deno.test("a local number is sent to the payment server as a 256 number", async () => {
  let body = "";
  const realFetch = globalThis.fetch;
  await withEnv(ON, () => json(200, { state: "succeeded", state_reason: "provider_ok", duplicate: false, provider: {} }), async () => {
    const inner = globalThis.fetch;
    globalThis.fetch = (async (input: any, init: any) => { body = String(init?.body || ""); return await inner(input, init); }) as typeof fetch;
    const r = await pay({ phone: "0770000000" });
    assertEquals(r.transactionRef, "AR-test0001-1");
    assertEquals(JSON.parse(body).msisdn, "256770000000");
  });
  globalThis.fetch = realFetch;
});
