import { describe, expect, it } from "vitest";

import { fundableAccounts, fundProblem, moveProblem } from "./treasuryMove";

const accounts = [
  { code: "general", kind: "operating", balance: 500_000, name: "General" },
  { code: "profits", kind: "operating", balance: 80_000, name: "Profits" },
  { code: "user_wallets", kind: "liability", balance: 900_000, name: "User Wallets" },
  { code: "cash_at_bank", kind: "holding", balance: 2_000_000, name: "Cash at Bank" },
];

describe("treasury fund and move checks", () => {
  it("never offers staff wallets or Cash at Bank", () => {
    expect(fundableAccounts(accounts).map((a) => a.code)).toEqual(["general", "profits"]);
    expect(fundProblem({ account: "user_wallets", amount: 1000 }, accounts)).toContain("Choose the account");
    expect(moveProblem({ from: "cash_at_bank", to: "general", amount: 1000 }, accounts)).toContain("leaves");
  });
  it("needs whole shillings above zero", () => {
    expect(fundProblem({ account: "general", amount: 0 }, accounts)).toContain("whole shillings");
    expect(fundProblem({ account: "general", amount: 10.5 }, accounts)).toContain("whole shillings");
    expect(fundProblem({ account: "general", amount: 2_000_000 }, accounts)).toBeNull();
  });
  it("moves only between two different accounts and never more than the account holds", () => {
    expect(moveProblem({ from: "profits", to: "profits", amount: 1000 }, accounts)).toContain("different");
    expect(moveProblem({ from: "profits", to: "general", amount: 80_001 }, accounts)).toContain("holds only UGX 80,000");
    expect(moveProblem({ from: "profits", to: "general", amount: 80_000 }, accounts)).toBeNull();
  });
});
