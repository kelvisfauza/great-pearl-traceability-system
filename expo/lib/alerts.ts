import { defineNotifications } from "@/lib/os/notifications";

/** The one set of phone notifications this app sends. */
export const alerts = defineNotifications({
  approval: {
    label: "Approvals waiting",
    // A request waiting for a decision holds up a colleague's money or work now.
    interruption: "timeSensitive",
    hiddenPreview: "A request is waiting for your approval",
  },
  call: {
    label: "Incoming calls",
    // A colleague is calling right now.
    interruption: "timeSensitive",
    hiddenPreview: "A colleague is calling you",
    // Answer brings the app forward, where the microphone can open; Decline is finished without it.
    actions: [
      { id: "answer", title: "Answer", opensApp: true },
      { id: "decline", title: "Decline", destructive: true },
    ],
  },
  prices: {
    label: "Buying price reminders",
    // Suppliers and stations wait on the day's prices.
    interruption: "timeSensitive",
  },
  message: {
    label: "New messages",
    hiddenPreview: "You have a new message",
    // Answered from the alert itself, over whatever app is open; sent without opening this one (lib/chat-reply.ts).
    actions: [{ id: "reply", title: "Reply", reply: { placeholder: "Message", send: "Send" } }],
  },
  notice: {
    label: "System notifications",
    hiddenPreview: "You have a new notification",
  },
});
