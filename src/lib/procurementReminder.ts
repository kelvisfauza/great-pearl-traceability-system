// Rules for a reminder text to a supplier, as the website's Action Center and the text service apply them.

export const REMINDER_MAX = 900;

/** Why a reminder cannot be sent, or null when it can. */
export function reminderProblem(message: string): string | null {
  const text = message.trim();
  if (!text) return "Type the message to send.";
  if (text.length > REMINDER_MAX) return `Keep the message under ${REMINDER_MAX} characters.`;
  // The text service refuses notices that mention codes or passwords.
  if (/\b(?:code|password)\b/i.test(text)) return "A reminder cannot mention a code or a password.";
  return null;
}

/** How many texts a message is sent as. */
export const smsParts = (message: string) => Math.max(1, Math.ceil(message.length / 160));

interface Answer {
  success?: boolean;
  deduplicated?: boolean;
  blocked?: boolean;
  reason?: string;
  error?: string;
}

/** What to tell the sender, from the text service's answer. Nothing is called sent unless the service says so. */
export function reminderOutcome(answer: Answer | null, supplier: string): { ok: boolean; message: string } {
  if (answer?.success === true && !answer.deduplicated && !answer.blocked)
    return { ok: true, message: `Reminder sent to ${supplier}.` };
  if (answer?.deduplicated)
    return { ok: false, message: `Not sent: ${answer.reason?.replace(/\.$/, "") || "the same message was sent recently"}.` };
  if (/saved-event notification workflow/i.test(answer?.error ?? ""))
    return { ok: false, message: "Only administrators, HR and Finance can send reminder texts." };
  if (/saved active employee or supplier/i.test(answer?.error ?? ""))
    return { ok: false, message: `${supplier}'s phone number is not accepted for texts. Check it on their profile.` };
  return { ok: false, message: `The reminder to ${supplier} could not be sent. Try again, or call them.` };
}
