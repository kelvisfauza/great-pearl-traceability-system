import { describe, expect, it } from "vitest";

import { openVault, recoverVaultPin, sendVaultResetCode, setVaultPin, vaultStatus } from "./vault.server";

// A stand-in for the database routines and the reset service: every call is recorded and answered from the
// test, so no real PIN is checked, no fee is taken and nothing is sent.
function fake(answers: { rpc?: unknown; service?: unknown | "down" }) {
  const calls: { name: string; args: unknown }[] = [];
  const client = {
    rpc: (name: string, args?: unknown) => {
      calls.push({ name, args });
      return Promise.resolve({ data: answers.rpc ?? null, error: null });
    },
    functions: {
      invoke: (name: string, request: unknown) => {
        calls.push({ name, args: request });
        return Promise.resolve(
          answers.service === "down" ? { data: null, error: { message: "down" } } : { data: answers.service ?? null, error: null },
        );
      },
    },
  };
  return { client: client as never, calls };
}

describe("the vault PIN step from the phone", () => {
  it("reads the status from the website's routine", async () => {
    const { client, calls } = fake({ rpc: { ok: true, has_pin: true, locked_until: null, server_unlocked: true } });
    expect(await vaultStatus(client)).toEqual({ hasPin: true, lockedUntil: null, serverUnlocked: true });
    expect(calls.map((call) => call.name)).toEqual(["vault_pin_status"]);
  });

  it("opens only when the routine accepts the PIN, and passes on its wrong-try count", async () => {
    const right = fake({ rpc: { ok: true } });
    expect((await openVault(right.client, "482915")).ok).toBe(true);
    expect(right.calls).toEqual([{ name: "vault_verify_pin", args: { p_pin: "482915" } }]);
    const wrong = fake({ rpc: { ok: false, error: "WRONG_PIN", message: "Wrong PIN. 4 tries left." } });
    expect(await openVault(wrong.client, "000001")).toEqual({ ok: false, message: "Wrong PIN. 4 tries left.", lockedUntil: null });
  });

  it("refuses a weak new PIN before asking the database", async () => {
    const { client, calls } = fake({ rpc: { ok: true } });
    expect(await setVaultPin(client, { pin: "123456" })).toEqual({ ok: false, message: "Please choose a less obvious PIN.", lockedUntil: null });
    expect(calls).toHaveLength(0);
  });

  it("sends a reset code or the current PIN with a change, never both", async () => {
    const reset = fake({ rpc: { ok: true } });
    expect((await setVaultPin(reset.client, { pin: "482915", resetCode: "771204", currentPin: "111222" })).ok).toBe(true);
    expect(reset.calls[0]?.args).toEqual({ p_pin: "482915", p_reset_code: "771204" });
    const change = fake({ rpc: { ok: false, error: "WRONG_PIN", message: "Your current PIN is wrong." } });
    expect((await setVaultPin(change.client, { pin: "482915", currentPin: "111222" })).message).toBe("Your current PIN is wrong.");
    expect(change.calls[0]?.args).toEqual({ p_pin: "482915", p_current_pin: "111222" });
    const first = fake({ rpc: { ok: true } });
    await setVaultPin(first.client, { pin: "482915" });
    expect(first.calls[0]?.args).toEqual({ p_pin: "482915" });
  });

  it("asks the reset service for a free code and reports a service that is down as not sent", async () => {
    const sent = fake({ service: { ok: true, smsSent: 1, emailSent: 1 } });
    expect((await sendVaultResetCode(sent.client)).ok).toBe(true);
    expect(sent.calls).toEqual([{ name: "vault-pin-reset", args: { body: {} } }]);
    expect((await sendVaultResetCode(fake({ service: "down" }).client)).ok).toBe(false);
  });

  it("asks for the paid recovery once and never claims a PIN when the service did not answer", async () => {
    const paid = fake({ service: { ok: true, pin: "480215", fee: 1000, overdraft: false, smsSent: 1, emailSent: 1 } });
    expect(await recoverVaultPin(paid.client)).toMatchObject({ ok: true, pin: "480215", fee: 1000 });
    expect(paid.calls).toEqual([{ name: "vault-pin-reset", args: { body: { mode: "paid_recover" } } }]);
    expect(await recoverVaultPin(fake({ service: "down" }).client)).toMatchObject({ ok: false, pin: null, fee: 0 });
  });
});
