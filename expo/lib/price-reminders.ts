import type { Planned } from "@/lib/os/notifications";

/** When Trade staff are reminded, by the phone's clock: twice in the morning for today, once in the evening for tomorrow. */
export const MORNING_REMINDERS = [
  { hour: 8, minute: 0 },
  { hour: 11, minute: 0 },
];
export const EVENING_REMINDER = { hour: 19, minute: 15 };

function startOfDay(now: Date, addDays: number): Date {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() + addDays);
  return day;
}

/**
 * The reminders to hand to the phone. A day whose prices are already waiting, approved or recorded is skipped:
 * the morning reminders start again the first day without prices, the evening one the next evening.
 */
export function priceReminders(desk: { todaySet: boolean; tomorrowSet: boolean }, now: Date): Planned<"prices">[] {
  const morningFrom = desk.tomorrowSet ? startOfDay(now, 2) : desk.todaySet ? startOfDay(now, 1) : undefined;
  const eveningFrom = desk.tomorrowSet ? startOfDay(now, 1) : undefined;
  return [
    ...MORNING_REMINDERS.map((at, i) => ({
      id: `today-${i}`,
      kind: "prices" as const,
      title: "Set today's buying prices",
      body: "Today's prices are not set yet. Tap to enter them.",
      at: { daily: at, from: morningFrom },
    })),
    {
      id: "tomorrow",
      kind: "prices" as const,
      title: "Set tomorrow's buying prices",
      body: "Tomorrow's prices are not set yet. Tap to enter them.",
      at: { daily: EVENING_REMINDER, from: eveningFrom },
    },
  ];
}
