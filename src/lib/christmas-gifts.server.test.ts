import { describe, expect, it } from "vitest";

import { assessGift, decideGift, giftCounts, giftDesk } from "./christmas-gifts.server";

const ME = "11111111-1111-4111-8111-111111111111";
const MY_ROW = "44444444-4444-4444-8444-444444444444";
const ALEX_ROW = "33333333-3333-4333-8333-333333333333";
const BEN_ROW = "55555555-5555-4555-8555-555555555555";
const OTHER_ADMIN = "66666666-6666-4666-8666-666666666666";
const AWARD = "77777777-7777-4777-8777-777777777777";

// A stand-in for the database: reads are answered from the test and every routine call is recorded,
// so no real gift, voucher or wallet is touched.
function fake(options: { admin?: boolean; finance?: boolean; administrator?: boolean; awards?: Record<string, unknown>[]; routine?: unknown; directory?: unknown }) {
  const rpcs: { name: string; args: Record<string, unknown> }[] = [];
  const awards = options.awards ?? [];
  const from = (table: string) => {
    const chain: Record<string, unknown> = {};
    let own = false;
    for (const method of ["select", "order", "range", "ilike", "or"]) chain[method] = () => chain;
    chain["eq"] = (column: string) => ((own = own || column === "auth_user_id"), chain);
    const answer = () => {
      if (table === "employees")
        return own
          ? { data: { id: MY_ROW, name: "Practice Admin", email: "admin@example.com", department: "Admin", role: "Administrator", disabled: false, status: "Active" }, error: null }
          : { data: [{ id: ALEX_ROW, name: "Alex Practice" }, { id: BEN_ROW, name: "Ben Practice" }, { id: MY_ROW, name: "Practice Admin" }], error: null };
      if (table === "christmas_gift_awards") return { data: awards, error: null };
      if (table === "christmas_vouchers")
        return {
          data: [
            { id: "v1", employee_id: ALEX_ROW, employee_name: "Alex Practice", voucher_amount: 50000, performance_rank: 1, performance_score: 90 },
            { id: "v2", employee_id: BEN_ROW, employee_name: "Ben Practice", voucher_amount: 40000, performance_rank: 2, performance_score: 80 },
            { id: "v3", employee_id: MY_ROW, employee_name: "Practice Admin", voucher_amount: 30000, performance_rank: 3, performance_score: 70 },
          ],
          error: null,
        };
      return { data: [], error: null };
    };
    chain["maybeSingle"] = () => Promise.resolve(answer());
    chain["then"] = (resolve: (value: unknown) => unknown) => Promise.resolve(answer()).then(resolve);
    return chain;
  };
  const rpc = (name: string, args: Record<string, unknown> = {}) => {
    rpcs.push({ name, args });
    const data =
      name === "is_current_user_admin" ? (options.admin ?? false)
      : name === "can_process_finance" ? (options.finance ?? false)
      : name === "is_current_user_administrator" ? (options.administrator ?? false)
      : name === "get_employee_directory" ? (options.directory ?? [])
      : (options.routine ?? { ok: true });
    return Promise.resolve({ data, error: null });
  };
  return { client: { from, rpc } as never, rpcs, actions: () => rpcs.filter((call) => call.name === "christmas_gift_action") };
}

const waitingAward = (over: Record<string, unknown> = {}) => ({ id: AWARD, employee_id: ALEX_ROW, performance_score: 75, amount: 150000, review_evidence: "Met every 2026 target", reviewed_by: OTHER_ADMIN, reviewed_email: "other@example.com", finance_by: null, status: "pending_finance", reference: null, created_at: "2026-12-19T08:00:00Z", ...over });

describe("phone Christmas gifts", () => {
  it("shows administrators the saved vouchers and who can still be assessed", async () => {
    const desk = await giftDesk(fake({ admin: true, finance: true, administrator: true, awards: [waitingAward()] }).client, ME);
    expect(desk.vouchers?.map((voucher) => [voucher.employee, voucher.assessed, voucher.canAssess])).toEqual([
      ["Alex Practice", true, false],
      ["Ben Practice", false, true],
      ["Practice Admin", false, false],
    ]);
    expect(desk.staff).toEqual([{ id: BEN_ROW, name: "Ben Practice" }]);
    expect(desk.awards[0]).toMatchObject({ employee: "Alex Practice", amount: 150000, canDecide: true, whyNot: null });
  });
  it("shows other staff only their own gift, never the management list", async () => {
    const desk = await giftDesk(fake({ awards: [waitingAward({ employee_id: MY_ROW })] }).client, ME);
    expect(desk).toMatchObject({ canAssess: false, canDecide: false, awards: [], vouchers: null, staff: [], myGift: { state: "Waiting for approval", amount: null } });
    expect(await giftCounts(fake({}).client, ME)).toBeNull();
  });
  it("counts what waits for an approver on the home screen", async () => {
    expect(await giftCounts(fake({ admin: true, finance: true, administrator: true, awards: [waitingAward()] }).client, ME)).toEqual({ waiting: 1, toAssess: 1 });
  });
  it("sends an assessment through the saved routine with the amount worked out on the server", async () => {
    const db = fake({ admin: true });
    expect(await assessGift(db.client, ME, { employeeId: BEN_ROW, score: 80, evidence: " Met every 2026 target ", seenAmount: 160000 })).toMatchObject({ ok: true });
    expect(db.actions()).toEqual([{ name: "christmas_gift_action", args: { p_action: "review", p_employee_id: BEN_ROW, p_score: 80, p_evidence: "Met every 2026 target" } }]);
  });
  it("refuses an assessment from a non-administrator, of oneself, or with a different amount shown", async () => {
    const entry = { employeeId: BEN_ROW, score: 80, evidence: "Met every 2026 target", seenAmount: 160000 };
    const staff = fake({});
    expect(await assessGift(staff.client, ME, entry)).toMatchObject({ ok: false });
    const admin = fake({ admin: true });
    expect(await assessGift(admin.client, ME, { ...entry, employeeId: MY_ROW })).toMatchObject({ ok: false });
    expect(await assessGift(admin.client, ME, { ...entry, seenAmount: 200000 })).toMatchObject({ ok: false });
    expect(staff.actions().length + admin.actions().length).toBe(0);
  });
  it("answers an assessment sent twice as already sent", async () => {
    const db = fake({ admin: true, awards: [waitingAward({ employee_id: BEN_ROW, reviewed_by: ME, performance_score: 80, amount: 160000 })], routine: { ok: false, error: "This employee already has a Christmas 2026 assessment" } });
    expect(await assessGift(db.client, ME, { employeeId: BEN_ROW, score: 80, evidence: "Met every 2026 target", seenAmount: 160000 })).toEqual({ ok: true, message: "This assessment was already sent and is waiting for approval. It was not sent twice." });
  });
  it("approves only as a different authorized person and only for the amount shown", async () => {
    const good = fake({ finance: true, awards: [waitingAward()] });
    expect(await decideGift(good.client, ME, { awardId: AWARD, decision: "approve", seenAmount: 150000 })).toMatchObject({ ok: true });
    expect(good.actions()).toEqual([{ name: "christmas_gift_action", args: { p_action: "approve", p_award_id: AWARD } }]);

    const refused = [
      fake({ finance: true, awards: [waitingAward({ reviewed_by: ME })] }),
      fake({ finance: true, awards: [waitingAward({ employee_id: MY_ROW })] }),
      fake({ finance: false, awards: [waitingAward()] }),
      fake({ finance: true, awards: [waitingAward({ amount: 100000 })] }),
      fake({ finance: true, awards: [waitingAward({ status: "rejected", finance_by: OTHER_ADMIN })] }),
    ];
    for (const db of refused) {
      expect(await decideGift(db.client, ME, { awardId: AWARD, decision: "approve", seenAmount: 150000 })).toMatchObject({ ok: false });
      expect(db.actions()).toEqual([]);
    }
  });
  it("answers a decision sent twice as already saved", async () => {
    const db = fake({ finance: true, awards: [waitingAward({ status: "ready", finance_by: ME })] });
    expect(await decideGift(db.client, ME, { awardId: AWARD, decision: "approve", seenAmount: 150000 })).toEqual({ ok: true, message: "You already approved this gift. It was not saved twice." });
    expect(db.actions()).toEqual([]);
  });
  it("shows a Finance approver the waiting gifts with names from the staff directory, and still lists them when names cannot be read", async () => {
    const named = await giftDesk(fake({ finance: true, awards: [waitingAward()], directory: [{ id: ALEX_ROW, name: "Alex Practice" }] }).client, ME);
    expect(named.awards).toHaveLength(1);
    expect(named.awards[0]).toMatchObject({ employee: "Alex Practice", waiting: true, canDecide: true });
    expect(named.vouchers).toBeNull();

    const unnamed = await giftDesk(fake({ finance: true, awards: [waitingAward()], directory: null }).client, ME);
    expect(unnamed.awards[0]).toMatchObject({ employee: "Employee", canDecide: true });
  });
});
