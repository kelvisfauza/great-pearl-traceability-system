import { describe, expect, test } from "bun:test";

import { readAction, readWaiting, whoRings } from "./callkit-rules";

describe("what the iPhone call screen says", () => {
  test("a ringing call carries who is calling", () => {
    expect(readAction({ type: "incoming", callId: "c1", name: "Alex", video: true, group: false })).toEqual({ type: "incoming", callId: "c1", name: "Alex", video: true, group: false });
  });
  test("a missing name still rings", () => {
    expect(readAction({ type: "incoming", callId: "c1" })).toEqual({ type: "incoming", callId: "c1", name: "A colleague", video: false, group: false });
  });
  test("answer, decline and end name their call", () => {
    expect(readAction({ type: "answer", callId: "c1", group: true })).toEqual({ type: "answer", callId: "c1", group: true });
    expect(readAction({ type: "decline", callId: "c1" })).toEqual({ type: "decline", callId: "c1", group: false });
    expect(readAction({ type: "end", callId: "c1" })).toEqual({ type: "end", callId: "c1", group: false });
  });
  test("anything without a call, or unknown, is left out", () => {
    expect(readAction({ type: "answer" })).toBeNull();
    expect(readAction({ type: "hold", callId: "c1" })).toBeNull();
    expect(readAction("answer")).toBeNull();
  });
  test("sound on and off needs no call", () => {
    expect(readAction({ type: "audio", on: true })).toEqual({ type: "audio", on: true });
  });
  test("what waited is read in order, and bad text is nothing", () => {
    expect(readWaiting('[{"type":"incoming","callId":"c1","name":"Alex"},{"type":"nonsense"},{"type":"answer","callId":"c1"}]').map((action) => action.type)).toEqual(["incoming", "answer"]);
    expect(readWaiting("not json")).toEqual([]);
    expect(readWaiting(null)).toEqual([]);
  });
});

describe("who rings", () => {
  test("the phone's own call screen rings alone once it shows the call", () => {
    expect(whoRings(true, true)).toBe("phone");
  });
  test("a phone with a calling address gives the call screen a moment first", () => {
    expect(whoRings(false, true)).toBe("app-later");
  });
  test("every other phone rings in the app at once", () => {
    expect(whoRings(false, false)).toBe("app");
  });
});
