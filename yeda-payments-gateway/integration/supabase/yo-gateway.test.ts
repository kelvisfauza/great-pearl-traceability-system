// Run with: bun test yeda-payments-gateway/integration/supabase
import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { gatewayPayout, gatewayStatus, signGatewayRequest, yoGatewayConfig } from "./yo-gateway.ts";

const cfg = { url: "https://gateway.invalid", keyId: "sandbox-tests", secret: "vector-secret-not-a-real-credential-0001" };
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const answer = (status: number, json: unknown) => { globalThis.fetch = (async () => new Response(JSON.stringify(json), { status })) as unknown as typeof fetch; };
const payout = () => gatewayPayout(cfg, { reference: "AR-test-0001", phone: "256770000000", amount: 1000, narrative: "Synthetic" });

test("signature matches the gateway's own vector", async () => {
  const expected = readFileSync(new URL("../../tests/signature_vector.txt", import.meta.url), "utf8").trim();
  const got = await signGatewayRequest(cfg.secret, "POST", "/v1/yo/status", "1800000000", "0123456789abcdef0123456789abcdef", '{"reference":"AR-vector-0001"}');
  expect(got).toBe(expected);
});

test("off by default and when anything is missing", () => {
  const env = (o: Record<string, string>) => (n: string) => o[n];
  const full = { YO_GATEWAY_ENABLED: "true", YO_GATEWAY_URL: "https://pay.example.org/", YO_GATEWAY_KEY_ID: "sandbox-x", YO_GATEWAY_HMAC_SECRET: "s".repeat(40) };
  expect(yoGatewayConfig(env({}))).toBeNull();
  expect(yoGatewayConfig(env({ ...full, YO_GATEWAY_ENABLED: "TRUE" }))).toBeNull();
  expect(yoGatewayConfig(env({ ...full, YO_GATEWAY_URL: "http://pay.example.org" }))).toBeNull();
  expect(yoGatewayConfig(env({ ...full, YO_GATEWAY_HMAC_SECRET: "short" }))).toBeNull();
  expect(yoGatewayConfig(env(full))?.url).toBe("https://pay.example.org");
});

test("gateway unreachable or timed out is uncertain, never failed", async () => {
  globalThis.fetch = (async () => { throw new Error("network"); }) as unknown as typeof fetch;
  expect((await payout()).outcome).toBe("uncertain");
  expect((await gatewayStatus(cfg, "AR-test-0001")).resolvedStatus).toBe("pending");
});

test("gateway errors that may follow a provider call are uncertain", async () => {
  answer(500, { error: "internal_error" });
  expect((await payout()).outcome).toBe("uncertain");
  answer(502, null);
  expect((await payout()).outcome).toBe("uncertain");
  answer(409, { error: "reference_conflict" });
  expect((await payout()).outcome).toBe("uncertain");
});

test("refusals before any provider call are explicit failures", async () => {
  for (const [status, error] of [[401, "unauthorized"], [422, "invalid_request"], [503, "payouts_disabled"]] as const) {
    answer(status, { error });
    expect(await payout()).toMatchObject({ outcome: "failed", reason: `gateway_refused_${error}` });
  }
});

test("saved states map through, and an unfinished one is uncertain", async () => {
  answer(200, { state: "pending", state_reason: "provider_accepted_pending", duplicate: false, provider: { transaction_reference: "T1", status_code: "1" } });
  expect(await payout()).toMatchObject({ outcome: "pending", transactionRef: "T1", statusCode: "1" });
  answer(200, { state: "submitting", state_reason: "claimed_before_provider_call", duplicate: true, provider: {} });
  expect(await payout()).toMatchObject({ outcome: "uncertain", duplicate: true });
  answer(200, { lookup: "not_found", provider: { status_code: "-30" } });
  expect(await gatewayStatus(cfg, "AR-test-0001")).toMatchObject({ resolvedStatus: "pending", lookup: "not_found" });
});
