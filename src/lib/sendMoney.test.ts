import { describe, expect, it } from "vitest";

import { PAUSED_SEND_CAP, sendQuote, sendableOverdraft, type SendPosition } from "./sendMoney";

const wallet = (over: Partial<SendPosition> = {}): SendPosition => ({ balance: 100_000, pending: 0, locked: 0, mustKeepReserve: false, overdraftLeft: 0, overdraftOwed: 0, ...over });

describe("sending money to a fellow employee", () => {
  it("needs at least UGX 500 in whole shillings", () => {
    expect(sendQuote(499, wallet(), null).problem).toBe("Minimum transfer is UGX 500.");
    expect(sendQuote(500, wallet(), null).problem).toBeNull();
    expect(sendQuote(1000.5, wallet(), null).problem).toBe("Enter the amount in whole shillings.");
  });

  it("is capped at UGX 50,000 while withdrawals are paused", () => {
    expect(sendQuote(50_000, wallet(), PAUSED_SEND_CAP).problem).toBeNull();
    expect(sendQuote(50_001, wallet(), PAUSED_SEND_CAP).problem).toContain("capped at UGX 50,000");
  });

  it("sends only unlocked money and not what is held for requests in progress", () => {
    expect(sendQuote(70_000, wallet({ locked: 40_000 }), null).problem).toContain("You can send up to UGX 60,000");
    expect(sendQuote(70_000, wallet({ pending: 40_000 }), null).problem).toContain("held for requests in progress");
  });

  it("charges 2.75% on the part taken from overdraft, on top of the amount", () => {
    const quote = sendQuote(140_000, wallet({ overdraftLeft: 200_000, overdraftOwed: 10_000 }), null);
    expect(quote).toEqual({ fromWallet: 100_000, fromOverdraft: 40_000, fee: 1100, owedAfter: 51_100, problem: null });
  });

  it("refuses when the overdraft cannot carry the shortfall and its fee", () => {
    const position = wallet({ overdraftLeft: 41_000 });
    expect(sendableOverdraft(position)).toBe(39_902);
    expect(sendQuote(139_902, position, null).problem).toBeNull();
    expect(sendQuote(140_000, position, null).problem).toContain("cannot cover the shortfall");
    expect(sendQuote(100_001, wallet(), null).problem).toBe("Not enough in your wallet. You can send up to UGX 100,000.");
  });

  it("keeps UGX 10,000 in the wallet of someone with a loan and no overdraft backstop", () => {
    expect(sendQuote(90_000, wallet({ mustKeepReserve: true }), null).problem).toBeNull();
    expect(sendQuote(90_001, wallet({ mustKeepReserve: true }), null).problem).toContain("UGX 10,000 must stay in your wallet");
  });

  it("refuses a wallet that is already below zero", () => {
    expect(sendQuote(1000, wallet({ balance: -5000, overdraftLeft: 50_000 }), null).problem).toContain("in overdraft (UGX 5,000)");
  });
});
