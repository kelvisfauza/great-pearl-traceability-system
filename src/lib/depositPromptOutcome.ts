/**
 * What the website should tell someone after asking for a mobile money prompt.
 * A refusal carries the service's own reason. Anything else that is not a clear
 * "sent" leaves the outcome unknown: the prompt may still reach the phone, so the
 * saved request must stay pending and the person must not be told to try again.
 */
export type PromptOutcome =
  | { kind: "sent" }
  | { kind: "refused"; reason: string }
  | { kind: "unknown" };

export const PROMPT_UNKNOWN_WORDS =
  "We could not tell whether the payment request reached your phone. If a prompt appears, you can approve it. Do not start another payment yet.";

type Answer = { status?: unknown; code?: unknown; message?: unknown; error?: unknown } | null | undefined;

const words = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

/** Decides the outcome from the function's answer (when it answered 2xx) and its error body (when it did not). */
export function readPromptAnswer(answer: Answer, failed: boolean, errorBody?: Answer): PromptOutcome {
  if (!failed && (answer?.status === "success" || answer?.code === 200)) return { kind: "sent" };
  const said = failed ? errorBody : answer;
  if (said?.status === "unknown") return { kind: "unknown" };
  const reason = words(said?.message) ?? words(said?.error);
  return reason ? { kind: "refused", reason } : { kind: "unknown" };
}

/** Reads a supabase.functions.invoke result, including the body of a non-2xx answer. */
export async function depositPromptOutcome(data: unknown, error: unknown): Promise<PromptOutcome> {
  if (!error) return readPromptAnswer(data as Answer, false);
  const response = (error as { context?: unknown }).context;
  const body = response instanceof Response ? ((await response.json().catch(() => null)) as Answer) : null;
  return readPromptAnswer(null, true, body);
}
