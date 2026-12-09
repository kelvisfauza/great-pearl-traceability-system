import { it } from "node:test";
import assert from "node:assert/strict";
import { riskCoverFee, riskCoverRate } from "./loanRiskCover";
it("no fee at 70 and above", () => { assert.equal(riskCoverFee(500000, 70), 0); assert.equal(riskCoverFee(500000, 95), 0); });
it("5% for 40-69", () => { assert.equal(riskCoverFee(500000, 69), 25000); assert.equal(riskCoverFee(500000, 40), 25000); });
it("10% below 40", () => { assert.equal(riskCoverFee(500000, 39), 50000); assert.equal(riskCoverRate(0), 0.1); });
