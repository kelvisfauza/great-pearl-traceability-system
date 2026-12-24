import { describe, expect, it } from "vitest";

import { REMEMBERED, rememberReply, replyWords } from "./reply-rules";

describe("a reply typed on a message alert", () => {
  it("is sent only when it has words", () => {
    expect(replyWords("  On my way ")).toBe("On my way");
    expect(replyWords("   ")).toBeNull();
    expect(replyWords(undefined)).toBeNull();
  });

  it("is never sent twice for the same answer", () => {
    const first = rememberReply([], "alert-1|10|reply");
    expect(first).toEqual(["alert-1|10|reply"]);
    expect(rememberReply(first ?? [], "alert-1|10|reply")).toBeNull();
    expect(rememberReply(first ?? [], "alert-2|11|reply")).toEqual(["alert-1|10|reply", "alert-2|11|reply"]);
  });

  it("remembers only the latest answers", () => {
    const many = Array.from({ length: REMEMBERED }, (_, i) => `k${i}`);
    expect(rememberReply(many, "new")?.length).toBe(REMEMBERED);
    expect(rememberReply(many, "new")?.[0]).toBe("k1");
  });
});
