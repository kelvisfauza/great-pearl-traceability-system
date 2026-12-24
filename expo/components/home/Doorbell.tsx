import { useEffect } from "react";

import { openDoorbell } from "@/lib/doorbell";
import { useStaffSession } from "@/lib/staff-session";

import { supabase } from "../../integrations/supabase/client";

/** Keeps the doorbell open while a person is signed in, so new messages and calls show without waiting. */
export function Doorbell() {
  const { phase } = useStaffSession();
  const ready = phase.kind === "ready" && !phase.staff.viewOnly;
  const email = phase.kind === "ready" ? phase.staff.email : null;

  useEffect(() => {
    if (!ready) return;
    let close: (() => void) | null = null;
    let stopped = false;
    void supabase.auth.getSession().then(({ data }) => {
      const userId = data.session?.user.id;
      if (!stopped && userId) close = openDoorbell(userId);
    });
    return () => {
      stopped = true;
      close?.();
    };
  }, [ready, email]);

  return null;
}
