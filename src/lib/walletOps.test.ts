import { describe, expect, it } from "vitest";

import { canRunNow, readWalletOpAnswer, walletOpFee, walletOpProblem, walletOpRights } from "./walletOps";

const entry = { kind: "debit" as const, amount: 20_000, reason: "Lost keys", confirm: "second_admin" as const, staffEmail: "alex@x.com", staffPhone: "0772123456", myEmail: "admin@x.com", canNow: false };

describe("admin wallet operations", () => {
  it("lets only the Super Admin run an operation at once", () => {
    expect(canRunNow("Super Admin", "someone@x.com")).toBe(true);
    expect(canRunNow("Administrator", "someone@x.com")).toBe(false);
    expect(walletOpProblem({ ...entry, confirm: "now" })).toMatch(/Super Admin/);
    expect(walletOpProblem({ ...entry, confirm: "now", canNow: true })).toBeNull();
  });
  it("needs an amount, a reason and, for a withdrawal or a texted code, a saved phone", () => {
    expect(walletOpProblem(entry)).toBeNull();
    expect(walletOpProblem({ ...entry, amount: 0 })).toMatch(/amount/);
    expect(walletOpProblem({ ...entry, reason: "x" })).toMatch(/reason/);
    expect(walletOpProblem({ ...entry, kind: "withdraw", staffPhone: null })).toMatch(/phone/);
    expect(walletOpProblem({ ...entry, confirm: "owner_code", staffPhone: " " })).toMatch(/code/);
    expect(walletOpProblem({ ...entry, kind: "transfer" })).toMatch(/receives/);
    expect(walletOpProblem({ ...entry, kind: "transfer", toEmail: "ALEX@x.com" })).toMatch(/different/);
  });
  it("never lets an administrator put money into their own wallet alone", () => {
    expect(walletOpProblem({ ...entry, kind: "credit", staffEmail: "Admin@x.com", confirm: "now", canNow: true })).toMatch(/own wallet/);
    expect(walletOpProblem({ ...entry, kind: "transfer", toEmail: "admin@x.com", confirm: "owner_code" })).toMatch(/own wallet/);
    expect(walletOpProblem({ ...entry, kind: "credit", staffEmail: "admin@x.com" })).toBeNull();
  });
  it("adds the withdrawal service charge only to withdrawals", () => {
    expect(walletOpFee("withdraw", 60_000)).toBe(1_600);
    expect(walletOpFee("withdraw", 60_001)).toBe(2_200);
    expect(walletOpFee("debit", 60_000)).toBe(0);
  });
  it("keeps the person who started an operation from approving it, except the Super Admin", () => {
    expect(walletOpRights({ status: "pending", confirm: "second_admin", mine: true }, false).approve).toBe(false);
    expect(walletOpRights({ status: "pending", confirm: "second_admin", mine: false }, false).approve).toBe(true);
    expect(walletOpRights({ status: "pending", confirm: "instant", mine: true }, true).approve).toBe(true);
    expect(walletOpRights({ status: "pending", confirm: "user_otp", mine: false }, true)).toEqual({ approve: false, code: true, reject: true });
    expect(walletOpRights({ status: "completed", confirm: "second_admin", mine: false }, true)).toEqual({ approve: false, code: false, reject: false });
  });
  it("calls an answer a refusal only when the service says why", () => {
    expect(readWalletOpAnswer({ ok: false, error: "Insufficient funds. Balance UGX 0." }, "approve").state).toBe("refused");
    expect(readWalletOpAnswer({ ok: false, payout_status: "uncertain", error: "x" }, "approve").state).toBe("unknown");
    expect(readWalletOpAnswer(null, "run").state).toBe("unknown");
    expect(readWalletOpAnswer({ ok: true, reference: "AWO-1" }, "run").state).toBe("done");
    expect(readWalletOpAnswer({ ok: true, awaiting_finance: true }, "approve").state).toBe("waiting");
    expect(readWalletOpAnswer({ ok: true, confirmation_method: "user_otp" }, "create").message).toMatch(/code/);
  });
  it("does not pass the payment service's own wording on", () => {
    expect(readWalletOpAnswer({ ok: false, error: 'GosentePay payout failed: {"code":400}' }, "run").message).not.toMatch(/Gosente|\{/);
  });
});
