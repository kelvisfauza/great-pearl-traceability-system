import { expect, test } from "bun:test";

import { walletOpFee } from "../../src/lib/walletOps";
import { walletOpCharge } from "./wallet-op-rules";

test("the charge shown on the phone is the one the website rules give", () => {
  for (const amount of [0, 499, 500, 60_000, 60_001, 500_000, 500_001, 1_000_000, 1_000_001]) {
    expect(walletOpCharge("withdraw", amount)).toBe(walletOpFee("withdraw", amount));
    expect(walletOpCharge("debit", amount)).toBe(0);
  }
});
