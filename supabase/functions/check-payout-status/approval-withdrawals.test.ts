import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { reconcileApprovalWithdrawal } from "./approval-withdrawals.ts";

const withdrawal = { id: "timothy-request", amount: 70000, payout_ref: "AR-f462603f-1795886362364" };
function fixture(result: any = { ok: true, restored: 72200 }) {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  return { calls, client: { rpc: async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args }); return { data: result, error: null };
  } } };
}
function response(transaction_status: string) {
  return { status: 200, body: { status: "success", transaction_status, ref: withdrawal.payout_ref, amount: 70000 } };
}

describe("Provider-confirmed Finance withdrawal reconciliation", () => {
  it("reconciles Timothy's UGX 70,000 failure despite the successful API envelope", async () => {
    const f = fixture();
    const result = await reconcileApprovalWithdrawal(f.client, withdrawal, response("failed"));
    assert.equal(result.outcome, "failed");
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].name, "reconcile_gosente_withdrawal");
    assert.equal(f.calls[0].args.p_request_id, "timothy-request");
    assert.equal(f.calls[0].args.p_outcome, "failed");
    assert.deepEqual(f.calls[0].args.p_evidence, { ref: withdrawal.payout_ref, amount: 70000, transaction_status: "failed" });
  });
  it("records a final success without requesting failure recovery", async () => {
    const f = fixture({ ok: true, restored: 0 });
    await reconcileApprovalWithdrawal(f.client, withdrawal, response("successful"));
    assert.equal(f.calls[0].args.p_outcome, "successful");
  });
  it("does not treat acceptance as completed or failed", async () => {
    const f = fixture();
    assert.equal((await reconcileApprovalWithdrawal(f.client, withdrawal, response("pending"))).changed, false);
    assert.equal(f.calls.length, 0);
  });
  it("does not refund on provider downtime", async () => {
    const f = fixture();
    await reconcileApprovalWithdrawal(f.client, withdrawal, { ...response("failed"), status: 503 });
    assert.equal(f.calls.length, 0);
  });
  it("refuses a different transaction reference", async () => {
    const f = fixture(); const r = response("failed"); r.body.ref = "different-ref";
    await assert.rejects(() => reconcileApprovalWithdrawal(f.client, withdrawal, r), /does not match/);
    assert.equal(f.calls.length, 0);
  });
  it("refuses a different payment amount", async () => {
    const f = fixture(); const r = response("failed"); r.body.amount = 50000;
    await assert.rejects(() => reconcileApprovalWithdrawal(f.client, withdrawal, r), /does not match/);
    assert.equal(f.calls.length, 0);
  });
  it("reports a failed restoration instead of claiming success", async () => {
    const f = fixture({ ok: false });
    await assert.rejects(() => reconcileApprovalWithdrawal(f.client, withdrawal, response("failed")), /reconciliation failed/);
  });
  it("does not count duplicate reconciliation as a second refund", async () => {
    const f = fixture({ ok: true, already_reconciled: true, restored: 0 });
    assert.equal((await reconcileApprovalWithdrawal(f.client, withdrawal, response("failed"))).changed, false);
  });
});