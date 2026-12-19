import { describe, expect, it } from "vitest";

import { requestWithdrawal, sendWithdrawalCode, startDeposit, withdrawalDesk } from "./vault-money.server";

const now = new Date("2026-12-19T08:00:00Z"); // a Saturday morning in Uganda
const USER = "11111111-1111-4111-8111-111111111111";

// A stand-in for the database, the code service and the deposit service: every save and every service call is
// recorded and answered from the test, so no real request is saved, no code is sent and no money moves.
function fake(options: {
  balance?: number;
  frozen?: boolean;
  paused?: boolean;
  usedToday?: number;
  code?: { success: boolean; error?: string };
  insertError?: { code: string; message: string };
  deposit?: { data: unknown; error: unknown };
}) {
  const inserts: { table: string; value: Record<string, unknown> }[] = [];
  const updates: { table: string; value: Record<string, unknown> }[] = [];
  const calls: { name: string; body: unknown }[] = [];
  const from = (table: string) => {
    let wrote: "insert" | "update" | null = null;
    let setting = "";
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "gte", "not"]) chain[method] = () => chain;
    chain["eq"] = (column: string, value: string) => (column === "setting_key" && (setting = value), chain);
    chain["insert"] = (value: Record<string, unknown>) => ((wrote = "insert"), inserts.push({ table, value }), chain);
    chain["update"] = (value: Record<string, unknown>) => ((wrote = "update"), updates.push({ table, value }), chain);
    chain["maybeSingle"] = () =>
      Promise.resolve(
        table === "employees"
          ? { data: { id: "emp-1", name: "Practice Person", email: "practice@example.com", department: "Store", position: "Clerk", phone: "0772000111", wallet_frozen: options.frozen ?? false, wallet_frozen_reason: "Audit", wallet_locked_amount: 0 }, error: null }
          : { data: { setting_value: setting === "withdrawal_control" ? { disabled: options.paused ?? false, disabled_reason: "Month-end count" } : { per_transaction: 500000, daily: 500000 } }, error: null },
      );
    chain["then"] = (resolve: (value: unknown) => unknown) =>
      Promise.resolve(
        wrote === "insert" && table === "approval_requests" && options.insertError
          ? { data: null, error: options.insertError }
          : table === "withdrawal_requests"
            ? { data: [{ amount: options.usedToday ?? 0, status: "pending" }], error: null }
            : { data: null, error: null },
      ).then(resolve);
    return chain;
  };
  const rpc = (name: string) =>
    Promise.resolve({
      data:
        name === "get_unified_user_id" ? "wallet-1"
        : name === "get_effective_wallet_balance" ? (options.balance ?? 100_000)
        : name === "get_overdraft_spendable" ? { overdraft_available: 0 }
        : name === "has_active_loan_obligation" ? false
        : 0,
      error: null,
    });
  const invoke = (name: string, request: { body: Record<string, unknown> }) => {
    calls.push({ name, body: request.body });
    if (name === "gosentepay-deposit") return Promise.resolve(options.deposit ?? { data: { status: "success", code: 200 }, error: null });
    return Promise.resolve({ data: request.body["action"] === "send_code" ? { success: true, message: "Withdrawal code sent to your phone." } : (options.code ?? { success: true }), error: null });
  };
  return { client: { from, rpc, functions: { invoke } } as never, inserts, updates, calls };
}

describe("withdrawing from the phone", () => {
  it("shows what can leave the wallet and the charge for an amount", async () => {
    const desk = await withdrawalDesk(fake({}).client, USER, 30_000, now);
    expect(desk).toMatchObject({ available: 100_000, minimum: 2000, phone: "0772000111", closed: null, quote: { charge: 1600, total: 31_600, problem: null } });
  });

  it("is closed while withdrawals are paused or the wallet is frozen, and sends no code", async () => {
    const paused = fake({ paused: true });
    expect((await withdrawalDesk(paused.client, USER, undefined, now)).closed).toBe("Month-end count");
    expect(await sendWithdrawalCode(paused.client, USER, { amount: 30_000, phone: "0772000111" }, now)).toMatchObject({ ok: false, message: "Month-end count" });
    expect(paused.calls).toHaveLength(0);
    const frozen = fake({ frozen: true });
    expect((await requestWithdrawal(frozen.client, USER, { amount: 30_000, phone: "0772000111", code: "48213" }, now)).message).toContain("Your wallet is frozen");
    expect(frozen.calls).toHaveLength(0);
    expect(frozen.inserts).toHaveLength(0);
  });

  it("sends the code only for an amount the wallet can carry with its charge", async () => {
    const short = fake({ balance: 31_000 });
    expect((await sendWithdrawalCode(short.client, USER, { amount: 30_000, phone: "0772000111" }, now)).ok).toBe(false);
    expect(short.calls).toHaveLength(0);
    const enough = fake({ balance: 31_600 });
    expect(await sendWithdrawalCode(enough.client, USER, { amount: 30_000, phone: "0772 000 111" }, now)).toEqual({ ok: true, message: "Withdrawal code sent to your phone.", charge: 1600, total: 31_600 });
    expect(enough.calls).toEqual([{ name: "withdrawal-request-verification", body: { action: "send_code", amount: 30_000, method: "MOBILE_MONEY" } }]);
  });

  it("asks for a code that did not arrive again by text and email", async () => {
    const { client, calls } = fake({});
    await sendWithdrawalCode(client, USER, { amount: 30_000, phone: "0772000111", again: true }, now);
    expect(calls[0]?.body).toMatchObject({ action: "send_code", channel: "text_email" });
  });

  it("saves nothing when the code is wrong", async () => {
    const { client, inserts } = fake({ code: { success: false, error: "Incorrect code. 2 attempts remaining." } });
    expect(await requestWithdrawal(client, USER, { amount: 30_000, phone: "0772000111", code: "00000" }, now)).toEqual({ ok: false, message: "Incorrect code. 2 attempts remaining.", reference: null, codeUsed: false });
    expect(inserts).toHaveLength(0);
  });

  it("saves the website's request once the code is right, for Admin then Finance", async () => {
    const { client, inserts } = fake({ balance: 300_000 });
    const answer = await requestWithdrawal(client, USER, { amount: 200_000, phone: "+256 772 000 111", code: "48213" }, now);
    expect(answer.ok).toBe(true);
    expect(answer.reference).toMatch(/^WR-2026-12-19-\d{4}$/);
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({ table: "approval_requests", value: { type: "Withdrawal Request", amount: 200_000, requestedby: "practice@example.com", status: "Pending Admin", approval_stage: "pending_admin", admin_approved: false, finance_approved: false, disbursement_method: "mobile_money", disbursement_phone: "256772000111", requires_three_approvals: true, priority: "High", details: { request_type: "withdrawal", payment_channel: "MOBILE_MONEY", user_id: USER } } });
  });

  it("passes on the database's own refusal and says the code is spent", async () => {
    const { client } = fake({ insertError: { code: "P0001", message: "You already have a withdrawal waiting for GosentePay to be funded. Wait until it is paid or cancelled." } });
    const answer = await requestWithdrawal(client, USER, { amount: 30_000, phone: "0772000111", code: "48213" }, now);
    expect(answer).toMatchObject({ ok: false, codeUsed: true, reference: null });
    expect(answer.message).toContain("waiting for GosentePay to be funded");
  });

  it("counts today's requests against the daily limit", async () => {
    const { client } = fake({ balance: 900_000, usedToday: 450_000 });
    expect((await sendWithdrawalCode(client, USER, { amount: 60_000, phone: "0772000111" }, now)).message).toContain("Daily limit is UGX 500,000");
  });
});

describe("depositing from the phone", () => {
  it("saves the pending record, then asks for the payment prompt", async () => {
    const { client, inserts, calls } = fake({});
    const answer = await startDeposit(client, USER, "practice@example.com", { amount: 20_000, phone: "0772000111" }, now);
    expect(answer.ok).toBe(true);
    expect(inserts[0]).toMatchObject({ table: "mobile_money_transactions", value: { user_id: USER, phone: "256772000111", amount: 20_000, transaction_type: "deposit", status: "pending", transaction_ref: answer.reference } });
    expect(calls[0]).toMatchObject({ name: "gosentepay-deposit", body: { phone: "256772000111", amount: 20_000, ref: answer.reference } });
  });

  it("refuses a small amount or a wrong number before anything is saved", async () => {
    const { client, inserts, calls } = fake({});
    expect((await startDeposit(client, USER, "practice@example.com", { amount: 400, phone: "0772000111" }, now)).ok).toBe(false);
    expect((await startDeposit(client, USER, "practice@example.com", { amount: 5_000, phone: "12345" }, now)).ok).toBe(false);
    expect(inserts).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  it("marks the deposit failed only when the service says why, and never calls an unknown outcome a failure", async () => {
    const refused = fake({ deposit: { data: { status: "error", code: 400, message: "Insufficient funds on the mobile money account" }, error: null } });
    expect(await startDeposit(refused.client, USER, "practice@example.com", { amount: 20_000, phone: "0772000111" }, now)).toEqual({ ok: false, message: "Insufficient funds on the mobile money account", reference: null });
    expect(refused.updates).toEqual([{ table: "mobile_money_transactions", value: { status: "failed" } }]);
    const unknown = fake({ deposit: { data: null, error: { message: "network" } } });
    const answer = await startDeposit(unknown.client, USER, "practice@example.com", { amount: 20_000, phone: "0772000111" }, now);
    expect(answer.ok).toBe(true);
    expect(answer.message).toContain("Do not start another deposit yet");
    expect(unknown.updates).toHaveLength(0);
  });
});
