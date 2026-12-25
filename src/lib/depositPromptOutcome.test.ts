import { describe, expect, it } from "vitest";
import { depositPromptOutcome, readPromptAnswer } from "./depositPromptOutcome";

describe("deposit prompt outcome", () => {
  it("is sent only on a clear success", () => {
    expect(readPromptAnswer({ status: "success", code: 200 }, false)).toEqual({ kind: "sent" });
  });

  it("is refused when the service says why", () => {
    expect(readPromptAnswer(null, true, { status: "error", message: "Invalid phone number" })).toEqual({
      kind: "refused",
      reason: "Invalid phone number",
    });
    expect(readPromptAnswer({ error: "Not allowed" }, false)).toEqual({ kind: "refused", reason: "Not allowed" });
  });

  it("is unknown, never a failure, when the service gave no clear answer", () => {
    expect(readPromptAnswer(null, true, { status: "unknown", ref: "DEP-1" })).toEqual({ kind: "unknown" });
    expect(readPromptAnswer(null, true, null)).toEqual({ kind: "unknown" });
    expect(readPromptAnswer({}, false)).toEqual({ kind: "unknown" });
  });

  it("reads the body of a non-2xx answer", async () => {
    const unclear = { context: new Response(JSON.stringify({ status: "unknown", ref: "DEP-1" }), { status: 502 }) };
    expect(await depositPromptOutcome(null, unclear)).toEqual({ kind: "unknown" });
    const refusal = { context: new Response(JSON.stringify({ status: "error", message: "Too small" }), { status: 400 }) };
    expect(await depositPromptOutcome(null, refusal)).toEqual({ kind: "refused", reason: "Too small" });
    expect(await depositPromptOutcome(null, new Error("Failed to fetch"))).toEqual({ kind: "unknown" });
  });
});
