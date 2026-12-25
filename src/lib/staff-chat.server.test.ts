import { describe, expect, it } from "vitest";

import { answerCall, finishCall, finishChatAttachment, joinGroupCall, placeCall, ringCallPhones, sendChatMessage, startChatAttachment, startGroupCall } from "./staff-chat.server";

const ME = "11111111-1111-4111-8111-111111111111";
const ALEX = "22222222-2222-4222-8222-222222222222";
const CALL = "33333333-3333-4333-8333-333333333333";
const CHAT = "44444444-4444-4444-8444-444444444444";

// A stand-in for the database and services: saves are recorded and answered from the test, so no real
// message, call, text or ring is made.
function fake(options: { call?: Record<string, unknown>; ringing?: boolean; noteExists?: boolean; uploaded?: boolean; groupStatus?: string; invited?: boolean } = {}) {
  const signed: string[] = [];
  const storage = {
    from: () => ({
      createSignedUploadUrl: (path: string) => (signed.push(path), Promise.resolve({ data: { signedUrl: `https://files.example/upload/${path}?token=t`, path, token: "t" }, error: null })),
      createSignedUrl: (path: string) => Promise.resolve(options.uploaded === false ? { data: null, error: { message: "Object not found" } } : { data: { signedUrl: `https://files.example/storage/v1/object/sign/chat-attachments/${path}?token=t` }, error: null }),
    }),
  };
  const inserts: { table: string; value: unknown }[] = [];
  const updates: { table: string; value: Record<string, unknown>; filters: Record<string, unknown> }[] = [];
  const invoked: string[] = [];
  let call = options.call ? { id: CALL, caller_id: ME, callee_id: ALEX, call_type: "audio", status: "ringing", started_at: "2026-12-21T10:00:00Z", answered_at: null, ended_at: null, caller_name: "Practice Me", ...options.call } : null;
  const from = (table: string) => {
    const filters: Record<string, unknown> = {};
    let update: Record<string, unknown> | null = null;
    let insert: unknown = null;
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "order", "limit", "neq", "gte", "lt", "is", "or"]) chain[method] = () => chain;
    chain["eq"] = (column: string, value: unknown) => ((filters[column] = value), chain);
    chain["in"] = (column: string, value: unknown) => ((filters[column] = value), chain);
    chain["update"] = (value: Record<string, unknown>) => ((update = value), updates.push({ table, value, filters }), chain);
    chain["insert"] = (value: unknown) => ((insert = value), inserts.push({ table, value }), chain);
    const answer = () => {
      if (table === "employees") return { data: filters["auth_user_id"] === ME ? { name: "Practice Me", email: "me@example.com", department: "Store", role: "User", disabled: false, status: "Active" } : null, error: null };
      if (table === "call_sessions") {
        if (insert) return { data: { id: CALL }, error: null };
        if (update) {
          const allowed = Array.isArray(filters["status"]) ? (filters["status"] as string[]) : [filters["status"]];
          if (!call || !allowed.includes(call.status)) return { data: [], error: null };
          call = { ...call, ...update } as typeof call;
          return { data: [call], error: null };
        }
        if (filters["id"]) return { data: call, error: null };
        return { data: options.ringing ? [{ id: CALL }] : [], error: null };
      }
      if (table === "group_calls") {
        if (insert) return { data: { id: CALL }, error: null };
        if (update) return { data: null, error: null };
        return { data: { id: CALL, host_id: ALEX, call_type: "video", title: null, status: options.groupStatus ?? "active", conversation_id: null, started_at: "2026-12-21T10:00:00Z" }, error: null };
      }
      if (table === "group_call_participants") {
        if (insert) return { data: null, error: null };
        if (update) return { data: options.invited === false ? [] : [{ id: "row" }], error: null };
        return { data: [{ user_id: ALEX, status: "joined" }, { user_id: ME, status: "ringing" }], error: null };
      }
      if (table === "conversations") return { data: insert ? { id: CHAT } : filters["type"] ? [{ id: CHAT }] : { id: CHAT, name: null, type: "direct" }, error: null };
      if (table === "conversation_participants") {
        if (insert) return { data: null, error: null };
        if (filters["conversation_id"]) return { data: [{ user_id: ME }, { user_id: ALEX }], error: null, count: 2 };
        return { data: [{ conversation_id: CHAT, user_id: ME }, { conversation_id: CHAT, user_id: ALEX }], error: null };
      }
      if (table === "messages") {
        if (insert) return { data: { id: "m1", sender_id: ME, sender_name: "Practice Me", content: (insert as { content: string }).content, type: "text", created_at: "2026-12-21T10:05:00Z", read_at: null }, error: null };
        if (filters["sender_name"] === "Call") return { data: options.noteExists ? [{ id: "note" }] : [], error: null };
        return { data: [{ id: "earlier" }], error: null };
      }
      return { data: [], error: null };
    };
    chain["maybeSingle"] = () => Promise.resolve(answer());
    chain["single"] = () => Promise.resolve(answer());
    chain["then"] = (resolve: (value: unknown) => unknown) => Promise.resolve(answer()).then(resolve);
    return chain;
  };
  const rpc = (name: string) =>
    Promise.resolve({ data: name === "get_employee_directory" ? [{ auth_user_id: ALEX, name: "Alex Practice", department: "Quality", job_position: "Analyst" }, { auth_user_id: ME, name: "Practice Me", department: "Store", job_position: "Clerk" }] : [], error: null });
  const functions = { invoke: (name: string) => (invoked.push(name), Promise.resolve({ data: { iceServers: [{ urls: "turn:relay.example:3478", username: "u", credential: "c" }] }, error: null })) };
  return { client: { from, rpc, functions, storage } as never, inserts, updates, invoked, signed, current: () => call };
}

describe("phone messages", () => {
  it("saves a message under the sender's own name and refuses an empty one", async () => {
    const db = fake();
    expect(await sendChatMessage(db.client, ME, { id: CHAT, text: "  " })).toMatchObject({ ok: false, sent: null });
    expect(db.inserts).toHaveLength(0);
    const sent = await sendChatMessage(db.client, ME, { id: CHAT, text: " Lot 14 is ready " });
    expect(sent).toMatchObject({ ok: true, sent: { mine: true, text: "Lot 14 is ready" } });
    expect(db.inserts[0]).toEqual({ table: "messages", value: { conversation_id: CHAT, sender_id: ME, sender_name: "Practice Me", content: "Lot 14 is ready", type: "text" } });
  });
});

describe("phone attachments", () => {
  const file = { id: CHAT, name: "Contract.pdf", mime: "application/pdf", bytes: 2048 };

  it("prepares an upload only inside the sender's own folder, and refuses a file that is not allowed", async () => {
    const db = fake();
    const started = await startChatAttachment(db.client, ME, file, new Date(1700));
    expect(started).toMatchObject({ ok: true, path: `${ME}/1700.pdf` });
    expect(db.signed).toEqual([`${ME}/1700.pdf`]);
    expect(await startChatAttachment(db.client, ME, { ...file, name: "tool.exe", mime: "application/octet-stream" })).toMatchObject({ ok: false, uploadUrl: null });
    expect(db.signed).toHaveLength(1);
  });

  it("saves the message in the website's form, and never for someone else's file or one that did not arrive", async () => {
    const db = fake();
    expect(await finishChatAttachment(db.client, ME, { ...file, path: `${ALEX}/1.pdf` })).toMatchObject({ ok: false, sent: null });
    expect(await finishChatAttachment(fake({ uploaded: false }).client, ME, { ...file, path: `${ME}/1.pdf` })).toMatchObject({ ok: false, sent: null });
    expect(db.inserts).toHaveLength(0);
    expect(await finishChatAttachment(db.client, ME, { ...file, path: `${ME}/1.pdf` })).toMatchObject({ ok: true });
    expect(db.inserts[0]).toEqual({
      table: "messages",
      value: { conversation_id: CHAT, sender_id: ME, sender_name: "Practice Me", content: `https://files.example/storage/v1/object/sign/chat-attachments/${ME}/1.pdf?token=t`, type: "file", metadata: { fileName: "Contract.pdf", fileSize: 2048, mimeType: "application/pdf" } },
    });
  });
});

describe("phone group calls", () => {
  it("saves the call with the host joined and everyone else ringing", async () => {
    const db = fake();
    const started = await startGroupCall(db.client, ME, { userIds: [ALEX, ALEX], video: true });
    expect(started).toMatchObject({ ok: true, callId: CALL, video: true, people: [{ userId: ALEX, name: "Alex Practice" }] });
    expect(db.inserts[0]).toEqual({ table: "group_calls", value: { host_id: ME, call_type: "video", title: null, conversation_id: null, status: "ringing" } });
    expect(db.inserts[1]?.value).toMatchObject([{ call_id: CALL, user_id: ME, status: "joined" }, { call_id: CALL, user_id: ALEX, status: "ringing" }]);
    expect(db.invoked).toContain("send-call-push");
  });

  it("refuses a call with nobody else, or with someone who is not active staff", async () => {
    const db = fake();
    expect(await startGroupCall(db.client, ME, { userIds: [ME], video: false })).toMatchObject({ ok: false, message: "Choose at least one colleague to call." });
    expect(await startGroupCall(db.client, ME, { userIds: [CHAT], video: false })).toMatchObject({ ok: false, callId: null });
    expect(db.inserts).toHaveLength(0);
  });

  it("lets only an invited person join, and nobody join a call that has ended", async () => {
    expect(await joinGroupCall(fake().client, ME, CALL)).toMatchObject({ ok: true, callId: CALL, video: true, people: [{ userId: ALEX }] });
    expect(await joinGroupCall(fake({ invited: false }).client, ME, CALL)).toMatchObject({ ok: false, message: "You were not invited to this call." });
    const ended = fake({ groupStatus: "ended" });
    expect(await joinGroupCall(ended.client, ME, CALL)).toMatchObject({ ok: false, message: "This call has already ended." });
    expect(ended.updates).toHaveLength(0);
  });
});

describe("phone voice calls", () => {
  it("starts a voice call as the caller and returns the relay addresses", async () => {
    const db = fake();
    const placed = await placeCall(db.client, ME, ALEX, new Date(), false, async () => "online");
    expect(placed).toMatchObject({ ok: true, callId: CALL, name: "Alex Practice" });
    expect(placed.iceServers.at(-1)).toEqual({ urls: ["turn:relay.example:3478"], username: "u", credential: "c" });
    expect(db.inserts[0]).toEqual({ table: "call_sessions", value: { caller_id: ME, callee_id: ALEX, call_type: "audio", status: "ringing", caller_name: "Practice Me" } });
  });

  it("tells the caller a colleague is offline instead of ringing, and notes the try as a missed call", async () => {
    const db = fake();
    const placed = await placeCall(db.client, ME, ALEX, new Date("2026-12-22T19:00:00Z"), false, async () => "offline");
    expect(placed).toMatchObject({ ok: false, offline: true, callId: null });
    expect(placed.message).toMatch(/Alex Practice is offline/);
    expect(db.inserts[0]).toMatchObject({ table: "call_sessions", value: { status: "missed", callee_id: ALEX } });
    expect(db.inserts.some((entry) => entry.table === "call_sessions" && (entry.value as { status?: string }).status === "ringing")).toBe(false);
  });

  it("rings a colleague who is signed in on a phone, and says how they are reached", async () => {
    const placed = await placeCall(fake().client, ME, ALEX, new Date(), false, async () => "phone");
    expect(placed).toMatchObject({ ok: true, callId: CALL, reach: "phone" });
  });

  it("does not start a second call while one is ringing, or a call to oneself", async () => {
    const db = fake({ ringing: true });
    expect(await placeCall(db.client, ME, ALEX, new Date(), false, async () => "online")).toMatchObject({ ok: false, callId: null });
    expect(db.inserts).toHaveLength(0);
    await expect(placeCall(fake().client, ME, ME)).rejects.toMatchObject({ status: 400 });
  });

  it("sends the call at once when the phone holds its own connection details, and rings the closed phone after answering", async () => {
    const db = fake();
    const after: Promise<unknown>[] = [];
    const placed = await placeCall(db.client, ME, ALEX, new Date(), false, async () => "phone", { ownServers: true, later: (work) => void after.push(work) });
    expect(placed).toMatchObject({ ok: true, callId: CALL, iceServers: [] });
    expect(db.invoked).not.toContain("get-ice-servers");
    // The ring is handed over to finish by itself, and it does leave.
    expect(after).toHaveLength(1);
    await after[0];
    expect(db.invoked).toContain("send-call-push");
  });

  it("answers without fetching connection details the phone already holds", async () => {
    const db = fake({ call: { caller_id: ALEX, callee_id: ME } });
    expect(await answerCall(db.client, ME, CALL, true)).toMatchObject({ ok: true, iceServers: [] });
    expect(db.invoked).not.toContain("get-ice-servers");
  });

  it("rings a closed phone for a website call only for its caller, and only while it rings", async () => {
    expect(await ringCallPhones(fake({ call: {} }).client, ME, CALL)).toEqual({ ok: true });
    expect(await ringCallPhones(fake({ call: { caller_id: ALEX, callee_id: ME } }).client, ME, CALL)).toEqual({ ok: false });
    expect(await ringCallPhones(fake({ call: { status: "ended" } }).client, ME, CALL)).toEqual({ ok: false });
    // A call the caller just gave up on is passed on, so the phone stops ringing; an answered one is not.
    const justNow = new Date().toISOString();
    expect(await ringCallPhones(fake({ call: { status: "ended", ended_at: justNow } }).client, ME, CALL)).toEqual({ ok: true });
    expect(await ringCallPhones(fake({ call: { status: "ended", ended_at: justNow, answered_at: justNow } }).client, ME, CALL)).toEqual({ ok: false });
  });

  it("answers only a call that still rings for this person", async () => {
    expect(await answerCall(fake({ call: { caller_id: ALEX, callee_id: ME } }).client, ME, CALL)).toMatchObject({ ok: true });
    expect(await answerCall(fake({ call: { caller_id: ALEX, callee_id: ME, status: "missed" } }).client, ME, CALL)).toMatchObject({ ok: false, message: "This call has already ended." });
    expect(await answerCall(fake({ call: {} }).client, ME, CALL)).toMatchObject({ ok: false });
  });

  it("records an unanswered call in the conversation once, in the website's words", async () => {
    const db = fake({ call: {} });
    expect(await finishCall(db.client, ME, { id: CALL, outcome: "missed" })).toMatchObject({ ok: true });
    expect(db.current()?.status).toBe("missed");
    expect(db.inserts.filter((entry) => entry.table === "messages").map((entry) => (entry.value as { content: string }).content)).toEqual(["📞 Missed audio call"]);
    const again = fake({ call: { status: "missed" }, noteExists: true });
    await finishCall(again.client, ME, { id: CALL, outcome: "ended" });
    expect(again.inserts).toHaveLength(0);
    expect(again.updates.filter((entry) => entry.table === "call_sessions")).toHaveLength(0);
  });

  it("lets the person called decline without writing the caller's conversation line", async () => {
    const db = fake({ call: { caller_id: ALEX, callee_id: ME } });
    expect(await finishCall(db.client, ME, { id: CALL, outcome: "declined" })).toMatchObject({ ok: true });
    expect(db.current()?.status).toBe("declined");
    expect(db.inserts).toHaveLength(0);
    expect(await finishCall(fake({ call: { caller_id: ALEX, callee_id: ME } }).client, ME, { id: CALL, outcome: "missed" })).toMatchObject({ ok: false });
  });
});
