/** What a reply typed on an alert must be to be sent: some words, within the length a message may have. */
export const REPLY_MAX = 4000;
/** How many answered alerts are remembered, so one answer is never sent twice. */
export const REMEMBERED = 40;

export function replyWords(text: string | null | undefined): string | null {
  const words = (text ?? "").trim();
  return words.length > 0 ? words.slice(0, REPLY_MAX) : null;
}

/** The remembered answers with `key` added, oldest dropped; null when this answer was already sent. */
export function rememberReply(sent: readonly string[], key: string): string[] | null {
  if (sent.includes(key)) return null;
  return [...sent, key].slice(-REMEMBERED);
}
