import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import { alerts } from "@/lib/alerts";
import { getPriceRequest } from "@/lib/api.gen";
import type { Planned } from "@/lib/os/notifications";
import { priceReminders } from "@/lib/price-reminders";
import { useStaffSession } from "@/lib/staff-session";

/**
 * Reminds Trade staff to set the day's buying prices, on the home screen and the locked phone, also while the
 * app is closed: the reminders are handed to the phone ahead of time and skip a day whose prices are already in.
 * Staff without Trade access get none.
 */
export function PriceReminders() {
  const { phase } = useStaffSession();
  const router = useRouter();
  const ready = phase.kind === "ready" && !phase.staff.viewOnly;
  const email = phase.kind === "ready" ? phase.staff.email : null;
  const [planned, setPlanned] = useState<Planned<"prices">[]>([]);

  alerts.useSchedule(planned, { scope: "prices" });
  alerts.useAction(
    "prices",
    useCallback(() => router.push("/trade-prices"), [router]),
  );

  useEffect(() => {
    if (!ready) return setPlanned([]);
    let current = true;
    const look = () =>
      getPriceRequest()
        .then((desk) => current && setPlanned(priceReminders(desk, new Date())))
        // No Trade access, or no connection: nothing new is planned; what the phone already holds stays.
        .catch((error: unknown) => current && (error as { status?: number })?.status === 403 && setPlanned([]));
    void look();
    const subscription = AppState.addEventListener("change", (state) => state === "active" && void look());
    return () => {
      current = false;
      subscription.remove();
    };
  }, [ready, email]);

  return null;
}
