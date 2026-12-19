import { describe, expect, it } from "vitest";

import { changeOverdraft, repayAdvance, requestAdvance, sendDesk, sendMoney, sendRecipients } from "./vault-services.server";

const now = new Date("2026-12-19T08:00:00Z");
const USER = "11111111-1111-4111-8111-111111111111";
const ALEX = "22222222-2222-4222-8222-222222222222";
const REF = "SEND-1797672000000-AB12";

// A stand-in for the database and the services: every save and call is recorded and answered from the test,
// so no real transfer, request, repayment or message is made.
function fake(options: {
  balance?: number;
  frozen?: boolean;
  paused?: boolean;
  admin?: boolean;
  overdraft?: { limit: number; owed: number };
  transfer?: Record<string, unknown>;
  alreadySent?: boolean;
  activeAdvance?: { id: string; owed: number } | null;
  pendingAdvance?: boolean;
  overdraftAccount?: { owed: number } | null;
}) {
  const inserts: { table: string; value: Record<string, unknown> }[] = [];
  const rpcs: { name: string; args: unknown }[] = [];
  const calls: { name: string; body: Record<string, unknown> }[] = [];
  const from = (table: string) => {
    let setting = "";
    let wrote = false;
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "order", "limit", "in", "or"]) chain[method] = () => chain;
    chain["eq"] = (column: string, value: string) => (column === "setting_key" && (setting = value), chain);
    chain["insert"] = (value: Record<string, unknown>) => ((wrote = true), inserts.push({ table, value }), chain);
    const answer = () => {
      if (wrote) return { data: null, error: null };
      if (table === "employees") return { data: { id: "e1", name: "Practice Person", email: "practice@example.com", department: "Store", position: "Clerk", phone: "0772000111", wallet_frozen: options.frozen ?? false, wallet_frozen_reason: null, wallet_locked_amount: 0 }, error: null };
      if (table === "system_settings") return { data: setting === "withdrawal_control" && options.paused ? { setting_value: { disabled: true, disabled_reason: "Month-end count" } } : null, error: null };
      if (table === "ledger_entries") return { data: options.alreadySent ? [{ id: "l1" }] : [], error: null };
      if (table === "employee_salary_advances") return { data: options.activeAdvance ? { id: options.activeAdvance.id, original_amount: 80_000, remaining_balance: options.activeAdvance.owed, created_at: "2026-12-01T08:00:00Z" } : null, error: null };
      if (table === "approval_requests") return { data: options.pendingAdvance ? { amount: 50_000, created_at: "2026-12-18T08:00:00Z" } : null, error: null };
      return { data: [], error: null };
    };
    chain["maybeSingle"] = () => Promise.resolve(answer());
    chain["then"] = (resolve: (value: unknown) => unknown) => Promise.resolve(answer()).then(resolve);
    return chain;
  };
  const rpc = (name: string, args: unknown) => {
    rpcs.push({ name, args });
    const data: Record<string, unknown> = {
      get_unified_user_id: USER,
      get_effective_wallet_balance: options.balance ?? 100_000,
      get_pending_wallet_commitments: 0,
      has_active_loan_obligation: false,
      has_overdraft_loan_backstop: false,
      is_current_user_admin: options.admin ?? false,
      get_overdraft_spendable: options.overdraft ? { has_overdraft: true, frozen: false, overdraft_limit: options.overdraft.limit, overdraft_outstanding: options.overdraft.owed } : { has_overdraft: false },
      get_wallet_transfer_recipients: [
        { id: ALEX, name: "Alex Practice", email: "alex@example.com", phone: "0772000222", wallet_account_number: "GAC-0002" },
        { id: "e1", name: "Practice Person", email: "Practice@example.com", phone: "0772000111", wallet_account_number: "GAC-0001" },
      ],
      transfer_wallet_funds_secure: options.transfer ?? { success: true, sender_wallet_after: 70_000, receiver_wallet_after: 45_000, overdraft_used: 0, overdraft_fee: 0 },
      repay_salary_advance_from_wallet: { ok: true, cleared: false, new_remaining: 20_000 },
      get_overdraft_account: options.overdraftAccount ? [{ id: "od1", approved_limit: 200_000, outstanding_balance: options.overdraftAccount.owed, available_overdraft: 200_000 - options.overdraftAccount.owed, frozen: false, days_negative: 0, total_interest: 0 }] : [],
    };
    return Promise.resolve({ data: data[name] ?? null, error: null });
  };
  const invoke = (name: string, request: { body: Record<string, unknown> }) => (calls.push({ name, body: request.body }), Promise.resolve({ data: { ok: true, limit: 200_000 }, error: null }));
  return { client: { from, rpc, functions: { invoke } } as never, inserts, rpcs, calls };
}

const transfers = (rpcs: { name: string }[]) => rpcs.filter((call) => call.name === "transfer_wallet_funds_secure");

describe("sending money from the phone", () => {
  it("lists fellow employees without the sender and without contact details", async () => {
    expect(await sendRecipients(fake({}).client, USER)).toEqual({ recipients: [{ id: ALEX, name: "Alex Practice", account: "GAC-0002" }] });
  });

  it("sends through the website's transfer routine to the saved person, then tells both sides", async () => {
    const { client, rpcs, calls } = fake({});
    const answer = await sendMoney(client, USER, { recipientId: ALEX, amount: 30_000, reference: REF, useOverdraft: false }, now);
    expect(answer).toMatchObject({ ok: true, reference: REF, message: "UGX 30,000 sent to Alex Practice." });
    expect(transfers(rpcs)).toEqual([{ name: "transfer_wallet_funds_secure", args: { p_receiver_email: "alex@example.com", p_amount: 30_000, p_reference: REF, p_use_overdraft: false } }]);
    expect(calls.map((call) => call.name).sort()).toEqual(["send-sms", "send-sms", "send-transactional-email", "send-transactional-email"]);
    expect(calls.find((call) => call.body["phone"] === "0772000222")?.body["message"]).toContain("you have received UGX 30,000 from Practice Person");
  });

  it("sends nothing from a frozen wallet, to an unknown person, or above what the wallet holds", async () => {
    const frozen = fake({ frozen: true });
    expect((await sendMoney(frozen.client, USER, { recipientId: ALEX, amount: 30_000, reference: REF, useOverdraft: false }, now)).message).toContain("Your wallet is frozen");
    const unknown = fake({});
    expect((await sendMoney(unknown.client, USER, { recipientId: "33333333-3333-4333-8333-333333333333", amount: 30_000, reference: REF, useOverdraft: false }, now)).ok).toBe(false);
    const short = fake({ balance: 20_000 });
    expect((await sendMoney(short.client, USER, { recipientId: ALEX, amount: 30_000, reference: REF, useOverdraft: false }, now)).message).toContain("You can send up to UGX 20,000");
    for (const tried of [frozen, unknown, short]) expect(transfers(tried.rpcs)).toHaveLength(0);
  });

  it("asks before drawing on overdraft and shows the 2.75% fee", async () => {
    const { client, rpcs } = fake({ balance: 20_000, overdraft: { limit: 100_000, owed: 0 } });
    const asked = await sendMoney(client, USER, { recipientId: ALEX, amount: 30_000, reference: REF, useOverdraft: false }, now);
    expect(asked).toMatchObject({ ok: false, needsOverdraft: true, quote: { fromWallet: 20_000, fromOverdraft: 10_000, fee: 275 } });
    expect(transfers(rpcs)).toHaveLength(0);
    await sendMoney(client, USER, { recipientId: ALEX, amount: 30_000, reference: REF, useOverdraft: true }, now);
    expect(transfers(rpcs)).toHaveLength(1);
  });

  it("caps a transfer at UGX 50,000 while withdrawals are paused, except for administrators", async () => {
    expect((await sendDesk(fake({ paused: true }).client, USER, 60_000, now)).quote?.problem).toContain("capped at UGX 50,000");
    expect((await sendDesk(fake({ paused: true, admin: true }).client, USER, 60_000, now)).quote?.problem).toBeNull();
  });

  it("does not send a repeated transfer twice, and passes on the routine's own refusal", async () => {
    const repeat = fake({ alreadySent: true });
    expect((await sendMoney(repeat.client, USER, { recipientId: ALEX, amount: 30_000, reference: REF, useOverdraft: false }, now)).message).toContain("was not sent twice");
    expect(transfers(repeat.rpcs)).toHaveLength(0);
    const refused = fake({ transfer: { success: false, error: "Receiver not found or inactive" } });
    const answer = await sendMoney(refused.client, USER, { recipientId: ALEX, amount: 30_000, reference: REF, useOverdraft: false }, now);
    expect(answer).toMatchObject({ ok: false, message: "Receiver not found or inactive" });
    expect(refused.calls).toHaveLength(0);
  });
});

describe("salary advance from the phone", () => {
  it("saves the website's request for Admin approval", async () => {
    const { client, inserts } = fake({});
    const answer = await requestAdvance(client, USER, { amount: 50_000, reason: "School fees" }, now);
    expect(answer.ok).toBe(true);
    expect(answer.message).toContain("4% access fee of UGX 2,000");
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({ table: "approval_requests", value: { type: "Salary Advance", amount: 50_000, requestedby: "practice@example.com", status: "Pending Admin", approval_stage: "pending_admin", details: { advance_type: "salary_advance", employee_email: "practice@example.com", advance_amount: 50_000, minimum_payment: 50_000 } } });
  });

  it("saves nothing above UGX 100,000 or while another advance is active or waiting", async () => {
    const tooMuch = fake({});
    expect((await requestAdvance(tooMuch.client, USER, { amount: 100_001, reason: "Rent" }, now)).message).toBe("Maximum salary advance is UGX 100,000.");
    const active = fake({ activeAdvance: { id: ALEX, owed: 40_000 } });
    expect((await requestAdvance(active.client, USER, { amount: 50_000, reason: "Rent" }, now)).message).toContain("active salary advance");
    const waiting = fake({ pendingAdvance: true });
    expect((await requestAdvance(waiting.client, USER, { amount: 50_000, reason: "Rent" }, now)).message).toContain("waiting for approval");
    for (const tried of [tooMuch, active, waiting]) expect(tried.inserts).toHaveLength(0);
  });

  it("repays from the wallet's own money only, never with overdraft", async () => {
    const { client, rpcs } = fake({ balance: 30_000, activeAdvance: { id: ALEX, owed: 50_000 } });
    expect((await repayAdvance(client, USER, { advanceId: ALEX, amount: 40_000 })).message).toContain("Your wallet has UGX 30,000");
    expect(rpcs.some((call) => call.name === "repay_salary_advance_from_wallet")).toBe(false);
    const paid = await repayAdvance(client, USER, { advanceId: ALEX, amount: 30_000 });
    expect(paid).toEqual({ ok: true, message: "UGX 30,000 paid from your wallet. You still owe UGX 20,000." });
    expect(rpcs.find((call) => call.name === "repay_salary_advance_from_wallet")?.args).toEqual({ p_advance_id: ALEX, p_amount: 30_000, p_use_overdraft: false });
  });
});

describe("overdraft from the phone", () => {
  it("turns on the caller's own overdraft through the website's service", async () => {
    const { client, calls } = fake({});
    expect((await changeOverdraft(client, USER, "activate")).message).toContain("Limit: UGX 200,000");
    expect(calls).toEqual([{ name: "overdraft-activate", body: { user_email: "practice@example.com", action: "activate" } }]);
  });

  it("does not close an overdraft that is still owed", async () => {
    const owing = fake({ overdraftAccount: { owed: 15_000 } });
    expect((await changeOverdraft(owing.client, USER, "close")).message).toContain("You still owe UGX 15,000");
    expect(owing.calls).toHaveLength(0);
    const clear = fake({ overdraftAccount: { owed: 0 } });
    expect((await changeOverdraft(clear.client, USER, "close")).ok).toBe(true);
    expect(clear.calls[0]?.body).toEqual({ user_email: "practice@example.com", action: "deactivate" });
  });
});
