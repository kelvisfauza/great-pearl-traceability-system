// The seasonal greeting on the sign-in page and the celebration after sign-in. Administrators set it in
// Settings (look, words, first and last day); nothing shows outside those days. Pure: no network or database.

export const SEASON_LOOKS = ["none", "new_year", "christmas", "other"] as const;
export type SeasonLook = (typeof SEASON_LOOKS)[number];

export interface SeasonalGreeting {
  look: SeasonLook;
  headline: string;
  message: string;
  /** First and last day it shows, as YYYY-MM-DD in Uganda time. */
  starts: string;
  ends: string;
  /** Whether the celebration plays once after each sign-in. */
  celebrate: boolean;
}

export const LOOK_LABEL: Record<SeasonLook, string> = {
  none: "No greeting",
  new_year: "New Year (fireworks)",
  christmas: "Christmas (snow)",
  other: "Another occasion (fireworks)",
};

/** Starting words for each look; the administrator can change them. */
export const LOOK_WORDS: Record<Exclude<SeasonLook, "none">, { headline: string; message: string }> = {
  new_year: { headline: "Happy New Year", message: "Wishing you a prosperous year ahead" },
  christmas: { headline: "Merry Christmas", message: "Season's greetings from all of us" },
  other: { headline: "", message: "" },
};

export const HEADLINE_MAX = 40;
export const MESSAGE_MAX = 120;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const isDay = (value: unknown): value is string => {
  if (typeof value !== "string" || !DAY.test(value)) return false;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value;
};

/** Today's date in Uganda, as YYYY-MM-DD. */
export const ugandaDay = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kampala" }).format(now);

/** The saved greeting read safely; anything unreadable is "no greeting". */
export function readGreeting(stored: unknown): SeasonalGreeting {
  const source = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};
  const look = SEASON_LOOKS.find((entry) => entry === source["look"]) ?? "none";
  return {
    look,
    headline: typeof source["headline"] === "string" ? source["headline"].trim().slice(0, HEADLINE_MAX) : "",
    message: typeof source["message"] === "string" ? source["message"].trim().slice(0, MESSAGE_MAX) : "",
    starts: isDay(source["starts"]) ? source["starts"] : "",
    ends: isDay(source["ends"]) ? source["ends"] : "",
    celebrate: source["celebrate"] !== false,
  };
}

/** The greeting to show now, or null: a look is chosen, it has a headline, and today is within its days. */
export function activeGreeting(stored: unknown, now: Date): SeasonalGreeting | null {
  const greeting = readGreeting(stored);
  if (greeting.look === "none" || !greeting.headline || !greeting.starts || !greeting.ends) return null;
  const today = ugandaDay(now);
  return today >= greeting.starts && today <= greeting.ends ? greeting : null;
}

/** What is wrong with a greeting about to be saved, in words to show beside the form, or null. */
export function greetingProblem(greeting: SeasonalGreeting): string | null {
  if (greeting.look === "none") return null;
  if (greeting.headline.trim().length < 2) return "Write the greeting, for example Happy New Year.";
  if (greeting.headline.length > HEADLINE_MAX) return `Keep the greeting under ${HEADLINE_MAX} characters.`;
  if (greeting.message.length > MESSAGE_MAX) return `Keep the message under ${MESSAGE_MAX} characters.`;
  if (!isDay(greeting.starts) || !isDay(greeting.ends)) return "Choose the first and the last day.";
  if (greeting.ends < greeting.starts) return "The last day cannot be before the first day.";
  return null;
}

/** One line saying whether it shows today. */
export function greetingStatus(greeting: SeasonalGreeting, now: Date): string {
  if (greeting.look === "none") return "No greeting is shown.";
  const today = ugandaDay(now);
  if (!greeting.starts || !greeting.ends) return "Not showing: choose the first and last day.";
  if (today < greeting.starts) return `Not showing yet: it starts on ${greeting.starts}.`;
  if (today > greeting.ends) return `Not showing: it ended on ${greeting.ends}.`;
  return `Showing now, until the end of ${greeting.ends}.`;
}
