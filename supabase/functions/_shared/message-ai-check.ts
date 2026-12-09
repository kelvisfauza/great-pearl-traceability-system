// AI review of outgoing messages. Returns the verdict; the caller decides whether to block (never codes or money).
import type {} from "./ai-gateway/models.d.ts";
import { streamResponse, GatewayError } from "npm:@lovable.dev/ai-gateway@0.1.22";

const SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["importance", "looks_repeated", "suggested_route", "reason"],
  properties: {
    importance: { type: "string", enum: ["high", "normal", "low"] },
    looks_repeated: { type: "boolean" },
    suggested_route: { type: "string", enum: ["bulksms", "yoola", "not_needed"] },
    reason: { type: "string" },
  },
};

const INSTRUCTIONS = `You review text messages a coffee company sends to staff and suppliers.
BulkSMS is expensive and is for high-level messages only: money received or paid, approvals, codes needed to act, and company-wide announcements.
Routine reminders and notices should use the cheaper YoolaSMS route. Say "not_needed" when the message adds nothing the person already got.
Rate importance and say whether it repeats one of the recent messages to the same person (same meaning, even if worded differently; new amounts or references are new).
Keep the reason under 20 words. Never include phone numbers or names in the reason.`;

export type AiVerdict = { importance: string; looks_repeated: boolean; suggested_route: string; reason: string } | null;

export async function aiCheckMessage(db: any, evalId: string, msg: { message: string; type: string; route: string; recent: string[] }): Promise<AiVerdict> {
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: INSTRUCTIONS,
      input: `Message type: ${msg.type}\nRoute used: ${msg.route}\nMessage: ${msg.message.slice(0, 600)}\nRecent messages to the same person (last 3 days):\n${msg.recent.slice(0, 8).map(r => "- " + r.slice(0, 200)).join("\n") || "(none)"}`,
      text: { format: { type: "json_schema", name: "message_check", schema: SCHEMA, strict: true } },
    });
    let out = "";
    for await (const ev of stream as any) {
      if (ev?.type === "response.output_text.delta") out += ev.delta ?? "";
    }
    const r = JSON.parse(out);
    await db.from("sms_evaluations").update({
      ai_importance: r.importance, ai_repeat: r.looks_repeated, ai_suggested_route: r.suggested_route,
      ai_reason: String(r.reason).slice(0, 300), ai_status: "done",
    }).eq("id", evalId);
    return r;
  } catch (e) {
    const code = e instanceof GatewayError ? e.code : "error";
    console.error("AI message check failed:", code);
    await db.from("sms_evaluations").update({ ai_status: "failed", ai_reason: `AI check unavailable (${code})` }).eq("id", evalId);
    return null;
  }
}
