import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { requireStaff } from "./internal-auth.ts";

async function withFixture(run: () => Promise<void>) {
  const keys = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ANON_KEY"];
  const previous = keys.map((key) => Deno.env.get(key));
  const fetchBefore = globalThis.fetch;
  Deno.env.set(keys[0], "https://fixture.supabase.co");
  Deno.env.set(keys[1], "fixture-service");
  Deno.env.set(keys[2], "fixture-public");
  globalThis.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.endsWith("/rest/v1/rpc/verify_internal_edge_secret")) throw new Error("Unexpected authentication request");
    const body = JSON.parse(String(init?.body));
    return new Response(JSON.stringify(body.p_secret === "fixture-verified-secret"), { headers: { "Content-Type": "application/json" } });
  };
  try { await run(); } finally {
    globalThis.fetch = fetchBefore;
    keys.forEach((key, index) => previous[index] === undefined ? Deno.env.delete(key) : Deno.env.set(key, previous[index] ?? ""));
  }
}
Deno.test("verified private worker header allows trusted dispatch without a service key as caller token", async () => withFixture(async () => {
  const result = await requireStaff(new Request("https://fixture/notify", { headers: { "x-internal-secret": "fixture-verified-secret", Authorization: "Bearer fixture-public" } }), {});
  assertEquals(result instanceof Response, false);
  if (!(result instanceof Response)) assertEquals(result.internal, true);
}));
Deno.test("invalid private header cannot authorize a sender", async () => withFixture(async () => {
  const result = await requireStaff(new Request("https://fixture/notify", { headers: { "x-internal-secret": "wrong", Authorization: "Bearer fixture-public" } }), {});
  assertEquals(result instanceof Response && result.status, 401);
}));
Deno.test("unsigned requests still cannot send staff confirmations", async () => withFixture(async () => {
  const result = await requireStaff(new Request("https://fixture/notify"), {});
  assertEquals(result instanceof Response && result.status, 401);
}));