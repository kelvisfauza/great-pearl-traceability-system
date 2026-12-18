import { defineNotifications } from "@/lib/os/notifications";

/** The one set of phone notifications this app sends. */
export const alerts = defineNotifications({
  approval: {
    label: "Approvals waiting",
    // A request waiting for a decision holds up a colleague's money or work now.
    interruption: "timeSensitive",
    hiddenPreview: "A request is waiting for your approval",
  },
});
