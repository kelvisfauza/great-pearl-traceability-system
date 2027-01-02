import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

// Execute the real handler with isolated storage/provider doubles. No money is sent.
const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8").replace(/^import .*;\n/gm, "");
const compiled = typeof Bun !== "undefined" ? new Bun.Transpiler({ loader: "ts" }).transformSync(source) : stripTypeScriptTypes(source, { mode: "transform" });

async function release(options: {
  prepareError?: boolean;
  deleteError?: boolean;
  cash?: boolean;
  bank?: boolean;
  gosenteFailed?: boolean;
  gosenteUncertain?: boolean;
  reserveOk?: boolean;
} = {}) {
  let handler: (req: Request) => Promise<Response> = async () => new Response();
  let debit = 0;
  let providerCalls = 0;
  let reversals = 0;
  let prepareCalls = 0;
  let preparedReference = "";
  const updates: any[] = [];
  const releases: any[] = [];
  const svc = {
    rpc: async (name: string, args: any) => {
      if (name === "prepare_approval_withdrawal") {
        prepareCalls++;
        if (options.prepareError) return { data: null, error: { message: "INSUFFICIENT_WALLET_FUNDS: no provider request was sent" } };
        debit = -Number(args.p_amount || 72000);
        // The real RPC gets amount from the locked request; the test double uses it here.
        debit = -72000;
        preparedReference = `WD-APPROVAL-request-1-${args.p_provider_reference}`;
        return { data: { ok: true, ledger_reference: preparedReference, service_fee: 2200, total_deducted: 74200 }, error: null };
      }
      if (name === "release_secured_wallet_withdrawal") {
        releases.push(args);
        assert.equal(args.p_ledger_reference, preparedReference);
        assert.match(args.p_ledger_reference, /AR-/);
        if (options.deleteError) return { data: null, error: { message: "delete refused" } };
        debit = 0;
        return { data: { ok: true, restored: 74200 }, error: null };
      }
      throw new Error(`Unexpected RPC ${name}`);
    },
    auth: { getUser: async () => ({ data: { user: { email: "finance@example.test" } } }) },
    functions: { invoke: async () => ({}) },
    from(table: string) {
      let operation = "select";
      const result = () => {
        if (table === "partial_payments") return { data: null };
        if (operation === "update") return { data: [{ id: "request-1" }] };
        return { data: { id: "request-1", status: "approved", amount: 72000, disbursement_phone: "256700000001", type: "Withdrawal request", title: "Wallet withdrawal", details: { request_type: "withdrawal", user_id: "employee-1", payout_verification: { status: "failed", reference: "old-ref" } } } };
      };
      const query: any = {
        select: () => query,
        eq: () => query,
        or: () => query,
        update: (value: any) => { operation = "update"; updates.push(value); return query; },
        maybeSingle: async () => result(),
        then: (resolve: any, reject: any) => Promise.resolve(result()).then(resolve, reject),
      };
      return query;
    },
  };
  new Function("serve", "createClient", "Deno", "treasuryReserve", "treasuryRelease", "yoPayout", "yoNormalize", "gosenteWithdraw", "isGosenteSuccess", "interpretGosenteTxStatus", "gsNormalize", "requireInternalOrAdmin", compiled)(
    (fn: typeof handler) => { handler = fn; }, () => svc, { env: { get: () => "test" } },
    async () => ({ ok: options.reserveOk ?? false, error: "Operations account is empty" }),
    async () => { reversals++; },
    async () => { providerCalls++; return { success: false, errorMessage: "Provider refused" }; },
    (phone: string) => phone,
    async () => {
      providerCalls++;
      if (options.gosenteUncertain) throw new Error("network timeout");
      return { status: 200, body: { status: "success", transaction_status: options.gosenteFailed ? "failed" : "accepted" } };
    },
    () => true,
    (body: any) => body?.transaction_status === "failed" ? "failed" : "pending",
    (phone: string) => phone,
    async () => null,
  );
  const provider = options.cash ? "cash" : options.bank ? "bank" : options.gosenteFailed || options.gosenteUncertain ? "gosente" : "yo";
  const response = await handler(new Request("http://localhost/payment", {
    method: "POST", headers: { Authorization: "Bearer test", "Content-Type": "application/json" },
    body: JSON.stringify({ request_id: "request-1", provider, phone: "256700000000" }),
  }));
  return { body: await response.json(), debit, providerCalls, reversals, updates, releases, prepareCalls, preparedReference };
}

describe("Secured Finance wallet payout attempts", () => {
  it("restores only the exact attempt after an explicitly failed Gosente response", async () => {
    const result = await release({ gosenteFailed: true });
    assert.equal(result.body.ok, false);
    assert.equal(result.body.payout_status, "failed");
    assert.equal(result.debit, 0);
    assert.equal(result.body.wallet_restoration_pending, false);
    assert.equal(result.updates.at(-1).details.total_deducted, 0);
    assert.equal(result.updates.at(-1).payout_ref, null);
    assert.equal(result.providerCalls, 1);
    assert.equal(result.releases.length, 1);
    assert.match(result.releases[0].p_ledger_reference, /WD-APPROVAL-request-1-AR-/);
  });
  it("does not draw Operations for a wallet withdrawal", async () => {
    const result = await release({ cash: true, reserveOk: false });
    assert.equal(result.debit, -72000);
    assert.equal(result.reversals, 0);
  });
  it("blocks the provider call when principal plus charge cannot be secured", async () => {
    const result = await release({ prepareError: true, gosenteFailed: true });
    assert.equal(result.providerCalls, 0);
    assert.equal(result.debit, 0);
    assert.equal(result.releases.length, 0);
    assert.match(result.body.error, /INSUFFICIENT_WALLET_FUNDS/);
  });
  it("keeps principal and charge secured after a timeout and forbids a retry", async () => {
    const result = await release({ gosenteUncertain: true });
    assert.equal(result.body.ok, false);
    assert.equal(result.body.payout_status, "uncertain");
    assert.equal(result.debit, -72000);
    assert.equal(result.releases.length, 0);
    assert.match(result.body.error, /Do not retry/);
    assert.equal(result.updates.at(-1).payout_status, "uncertain");
    assert.equal(result.updates.at(-1).payout_ref, result.body.payout_ref);
    assert.equal(result.updates.at(-1).details.total_deducted, 74200);
    assert.equal(result.updates.at(-1).details.payout_verification, null);
  });
  it("retains exactly one secured charge for a successful cash release", async () => {
    const result = await release({ cash: true });
    assert.equal(result.debit, -72000);
    assert.equal(result.body.payout_status, "cash_disbursed");
    assert.equal(result.body.service_fee, 2200);
    assert.equal(result.body.total_deducted, 74200);
    assert.equal(result.providerCalls, 0);
    assert.equal(result.releases.length, 0);
  });
  it("secures a manual bank release without calling a mobile-money provider", async () => {
    const result = await release({ bank: true });
    assert.equal(result.debit, -72000);
    assert.equal(result.body.payout_status, "sent");
    assert.match(result.body.payout_ref, /^BANK-AR-/);
    assert.equal(result.providerCalls, 0);
  });
  it("reports a failed restoration instead of claiming money was returned", async () => {
    const result = await release({ deleteError: true });
    assert.equal(result.debit, -72000);
    assert.match(result.body.error, /Wallet restoration failed: delete refused/);
    assert.match(result.updates.at(-1).payout_error, /Wallet restoration failed/);
    assert.equal(result.body.wallet_restoration_pending, true);
    assert.equal(result.updates.at(-1).details.wallet_restoration_pending, true);
    assert.equal(result.updates.at(-1).details.total_deducted, 74200);
    assert.equal(result.updates.at(-1).payout_ref, result.body.payout_ref);
    assert.match(result.body.payout_ref, /^AR-/);
  });
});
