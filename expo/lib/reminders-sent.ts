// The follow-ups a reminder was sent for since the app opened, so the list can say so, as the website does
// for the session. It is a note for the person, not a record: the text service keeps the real log.
const sent = new Set<string>();

export const markReminderSent = (followUpId: string) => void sent.add(followUpId);
export const reminderWasSent = (followUpId: string) => sent.has(followUpId);
