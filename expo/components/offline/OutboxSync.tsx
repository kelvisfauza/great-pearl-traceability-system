import { useCallback, useEffect } from "react";
import { AppState } from "react-native";

import { useToast } from "@/components/ui/Toast";
import { closeOutbox, openOutbox, sendWaiting, useOutbox } from "@/lib/offline/outbox";
import { useStaffSession } from "@/lib/staff-session";

const EVERY_MS = 60_000;

/** Sends the entries kept on this phone when the app opens, returns to the front, and every minute while any wait. */
export function OutboxSync() {
  const { phase, retry } = useStaffSession();
  const toast = useToast();
  const email = phase.kind === "ready" ? phase.staff.email : null;
  const waiting = useOutbox().filter((item) => item.state === "waiting").length;

  const send = useCallback(async () => {
    const result = await sendWaiting();
    if (result.sent > 0) toast.show({ message: result.sent === 1 ? "1 entry kept on this phone was sent." : `${result.sent} entries kept on this phone were sent.` });
    if (result.refused > 0) {
      toast.show({ message: result.refused === 1 ? "1 kept entry was not accepted. Open Kept on this phone." : `${result.refused} kept entries were not accepted. Open Kept on this phone.`, duration: 7000 });
    }
    if (result.signedOut) void retry();
  }, [retry, toast]);

  useEffect(() => {
    if (!email) return closeOutbox();
    let current = true;
    void openOutbox(email).then(() => {
      if (current) void send();
    });
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void send();
    });
    return () => {
      current = false;
      subscription.remove();
    };
  }, [email, send]);

  useEffect(() => {
    if (!email || waiting === 0) return;
    const timer = setInterval(() => void send(), EVERY_MS);
    return () => clearInterval(timer);
  }, [email, send, waiting]);

  return null;
}
